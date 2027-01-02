import { AspecPluginOptionsError, Codegen, ServiceClosure, serviceEvents, type CodegenContext, type PluginSchema } from "@aspec-lang/aspec-codegen";
import { Prelude, StructureShape, type ServiceShape } from "@aspec-lang/aspec-model";
import { HttpBindingResolver } from "@aspec-lang/plugin-http";
import { resolveOpenApiDialect, type OpenApiDialect, type OpenApiVersion } from "./dialect";
import { mapHttpOperationToOpenApi, mapServiceSecurity, OpenApiSchemaMapper } from "./shared";
import { cloudEventSchema } from "./shared/cloud-event";
import { applyExtensions } from "./shared/composition";

export interface OpenapiCodegenOptions extends Record<string, unknown> {
  readonly version: OpenApiVersion;
  readonly output: string;
  readonly service?: string;
  readonly services?: Readonly<Record<string, unknown>>;
  readonly title?: string;
  readonly serverUrl?: string;
}

const HTTP_BINDING_TRAITS = [
  "aspec.http#httpPath",
  "aspec.http#httpQuery",
  "aspec.http#httpHeader",
  "aspec.http#httpBody",
  "aspec.http#httpStatus",
  "aspec.http#filterable",
];

function isHttpBindingEnvelope(shape: StructureShape): boolean {
  if (shape.members.size === 0) return false;
  for (const member of shape.members.values()) {
    if (HTTP_BINDING_TRAITS.some((t) => member.hasTrait(t))) {
      return true;
    }
  }
  return false;
}

export class OpenapiCodegen extends Codegen<OpenapiCodegenOptions> {
  public static override readonly id = "aspec-openapi";

  public static override readonly schema: PluginSchema = {
    version: {
      type: "string",
      enum: ["3.1.0", "3.0.3"],
      default: "3.1.0",
      description: "OpenAPI specification version (3.1.0 or 3.0.3)",
    },
    output: {
      type: "string",
      default: "openapi.json",
      description: "Name or relative path of the generated OpenAPI file",
    },
    service: {
      type: "string",
      description: "Target a single service by short name or full ShapeId",
    },
    services: {
      type: "object",
      description: "Map of service names (or ShapeIds) to output OpenAPI file paths",
    },
    title: {
      type: "string",
      description: "Custom API title in info.title",
    },
    serverUrl: {
      type: "string",
      description: "Base URL added to servers[]",
    },
  };

  public override generate(context: CodegenContext<OpenapiCodegenOptions>): void {
    const dialect = resolveOpenApiDialect(context.options.version ?? "3.1.0");
    const { service: singleServiceQuery, services: multiServicesMap } = context.options;

    if (singleServiceQuery !== undefined && multiServicesMap !== undefined) {
      throw new AspecPluginOptionsError(`Options "service" and "services" in "${OpenapiCodegen.id}" are mutually exclusive. Use only one.`);
    }

    if (multiServicesMap !== undefined) {
      const entries = Object.entries(multiServicesMap);
      if (entries.length === 0) {
        throw new AspecPluginOptionsError(`Option "services" in "${OpenapiCodegen.id}" must map at least one service to an output path.`);
      }

      for (const [serviceQuery, rawOutput] of entries) {
        if (typeof rawOutput !== "string" || rawOutput.trim().length === 0) {
          throw new AspecPluginOptionsError(`Output path for service "${serviceQuery}" in "${OpenapiCodegen.id}.services" must be a non-empty string.`);
        }
        const matched = this.resolveTargetService(serviceQuery, context.services);
        const spec = this.buildSpecForServices([matched], context, dialect);
        context.emitArtifact(rawOutput.trim(), JSON.stringify(spec, null, 2));
      }
      return;
    }

    if (singleServiceQuery !== undefined) {
      const matched = this.resolveTargetService(singleServiceQuery, context.services);
      const spec = this.buildSpecForServices([matched], context, dialect);
      context.emitArtifact(context.options.output ?? "openapi.json", JSON.stringify(spec, null, 2));
      return;
    }

    const spec = this.buildSpecForServices(context.services, context, dialect);
    context.emitArtifact(context.options.output ?? "openapi.json", JSON.stringify(spec, null, 2));
  }

  private resolveTargetService(query: string, availableServices: readonly ServiceShape[]): ServiceShape {
    const matches = availableServices.filter((s) => (query.includes("#") ? s.id.toString() === query : s.id.name === query));

    if (matches.length === 0) {
      const availableNames = availableServices.map((s) => s.id.toString());
      throw new AspecPluginOptionsError(
        `Service "${query}" not found for "${OpenapiCodegen.id}". Available services: ${availableNames.length > 0 ? availableNames.join(", ") : "none"}.`,
      );
    }

    if (matches.length > 1) {
      throw new AspecPluginOptionsError(
        `Ambiguous service name "${query}" in "${OpenapiCodegen.id}" (matches: ${matches.map((s) => s.id.toString()).join(", ")}). Use a qualified ShapeId "namespace#Name".`,
      );
    }

    return matches[0]!;
  }

  private buildSpecForServices(
    services: readonly ServiceShape[],
    context: CodegenContext<OpenapiCodegenOptions>,
    dialect: OpenApiDialect,
  ): Record<string, unknown> {
    const schemaMapper = new OpenApiSchemaMapper(dialect);
    const paths: Record<string, Record<string, unknown>> = {};
    const events = new Map<string, Record<string, unknown>>();
    const extensions: Record<string, unknown> = {};
    const allSecuritySchemes: Record<string, Record<string, unknown>> = {};
    let globalSecurity: readonly Record<string, string[]>[] = [];

    for (const service of services) {
      applyExtensions(service, extensions);
      const closure = ServiceClosure.fromService(service, context.session);

      for (const s of [...closure.enums, ...closure.structures, ...closure.unions, ...closure.lists, ...closure.maps]) {
        if ("isInline" in s && s.isInline) continue;
        if (s.type === "structure" && isHttpBindingEnvelope(s as StructureShape)) continue;
        schemaMapper.registerComponent(s);
      }

      const security = mapServiceSecurity(service);
      Object.assign(allSecuritySchemes, security.securitySchemes);
      if (security.defaultSecurity.length > 0) {
        globalSecurity = security.defaultSecurity;
      }

      const knownSchemeNames = Object.keys(allSecuritySchemes);
      const httpOperations = HttpBindingResolver.resolveService(service);

      for (const opBinding of httpOperations) {
        const pathItem = (paths[opBinding.fullPath] ??= {});
        pathItem[opBinding.method] = mapHttpOperationToOpenApi(opBinding, schemaMapper, knownSchemeNames);
      }

      for (const event of serviceEvents(service)) {
        const payload = schemaMapper.refOrInline(event.shape);
        const schema = event.envelopeName ? schemaMapper.addSchema(event.envelopeName, cloudEventSchema(event.type, payload, dialect)) : payload;
        events.set(event.shape.id.toString(), { type: event.type, version: event.version, scope: event.scope, schema });
      }
    }

    const primaryService = services[0];
    const docNode = primaryService?.getTrait(Prelude.id("documentation"))?.toNode();
    const titleNode = primaryService?.getTrait(Prelude.id("title"))?.toNode();

    return {
      openapi: dialect.version,
      info: {
        title: context.options.title ?? (titleNode?.isStringNode() ? titleNode.value : (primaryService?.id.name ?? "Aspec API")),
        version: primaryService?.version ?? "1.0.0",
        ...(docNode?.isStringNode() ? { description: docNode.value } : {}),
      },
      ...(context.options.serverUrl ? { servers: [{ url: context.options.serverUrl }] } : {}),
      ...(globalSecurity.length > 0 ? { security: globalSecurity } : {}),
      paths,
      components: {
        schemas: Object.fromEntries(schemaMapper.schemas),
        ...(Object.keys(allSecuritySchemes).length > 0 ? { securitySchemes: allSecuritySchemes } : {}),
      },
      ...(events.size > 0 ? { "x-events": [...events.values()] } : {}),
      ...extensions,
    };
  }
}
