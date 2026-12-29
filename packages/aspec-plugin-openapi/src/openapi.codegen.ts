import { Codegen, ServiceClosure, type CodegenContext, type PluginSchema } from "@aspec-lang/aspec-codegen";
import { Prelude } from "@aspec-lang/aspec-model";
import { HttpBindingResolver } from "@aspec-lang/plugin-http";
import { resolveOpenApiDialect, type OpenApiVersion } from "./dialect";
import { mapHttpOperationToOpenApi, mapServiceSecurity, OpenApiSchemaMapper } from "./shared";

export interface OpenapiCodegenOptions extends Record<string, unknown> {
  readonly version: OpenApiVersion;
  readonly output: string;
  readonly title?: string;
  readonly serverUrl?: string;
}

export class OpenapiCodegen extends Codegen<OpenapiCodegenOptions> {
  public static override readonly id = "aspec-openapi";

  public static override readonly schema: PluginSchema = {
    version: {
      type: "string",
      enum: ["3.1.0", "3.0.3"],
      default: "3.1.0",
      description: "Version de la spécification OpenAPI (3.1.0 ou 3.0.3)",
    },
    output: {
      type: "string",
      default: "openapi.json",
      description: "Nom ou chemin relatif du fichier OpenAPI généré",
    },
    title: {
      type: "string",
      description: "Titre personnalisé de l'API dans info.title",
    },
    serverUrl: {
      type: "string",
      description: "URL de base ajoutée dans servers[]",
    },
  };

  public override generate(context: CodegenContext<OpenapiCodegenOptions>): void {
    const dialect = resolveOpenApiDialect(context.options.version ?? "3.1.0");
    const schemaMapper = new OpenApiSchemaMapper(dialect);

    const paths: Record<string, Record<string, unknown>> = {};
    const allSecuritySchemes: Record<string, Record<string, unknown>> = {};
    let globalSecurity: readonly Record<string, string[]>[] = [];

    for (const service of context.services) {
      const closure = ServiceClosure.fromService(service, context.session);

      // Pré-enregistrer les shapes nommées du service dans components.schemas
      for (const s of [...closure.enums, ...closure.structures, ...closure.unions, ...closure.lists, ...closure.maps]) {
        if ("isInline" in s && s.isInline) continue;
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
    }

    const primaryService = context.services[0];
    const docNode = primaryService?.getTrait(Prelude.id("documentation"))?.toNode();
    const titleNode = primaryService?.getTrait(Prelude.id("title"))?.toNode();

    const spec: Record<string, unknown> = {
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
    };

    const outputPath = context.options.output ?? "openapi.json";
    context.emitArtifact(outputPath, JSON.stringify(spec, null, 2));
  }
}
