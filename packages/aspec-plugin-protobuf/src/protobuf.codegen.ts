import { AspecPluginOptionsError, Codegen, CodeWriter, ServiceClosure, serviceEvents, type CodegenContext, type PluginSchema } from "@aspec-lang/aspec-codegen";
import { EnumShape, Prelude, StructureShape, UnionShape, type ServiceShape } from "@aspec-lang/aspec-model";
import { resolveProtobufDialect, type ProtobufDialect, type ProtobufSyntaxDialect } from "./dialect";
import { ProtobufEmitter, ProtobufTypeMapper, type ProtobufValidationMode } from "./shared";

export interface ProtobufCodegenOptions extends Record<string, unknown> {
  readonly syntax: ProtobufSyntaxDialect;
  readonly validation: ProtobufValidationMode;
  readonly output: string;
  readonly service?: string;
  readonly services?: Readonly<Record<string, unknown>>;
  readonly googleApiHttp?: boolean;
  readonly imports?: readonly string[];
  readonly goPackage?: string;
  readonly javaPackage?: string;
  readonly javaMultipleFiles?: boolean;
}

export class ProtobufCodegen extends Codegen<ProtobufCodegenOptions> {
  public static override readonly id = "aspec-protobuf";

  public static override readonly schema: PluginSchema = {
    syntax: {
      type: "string",
      enum: ["proto3", "edition-2023", "edition-2024", "proto2"],
      default: "proto3",
      description: "Protobuf syntax or edition (proto3, edition-2023, edition-2024, proto2)",
    },
    validation: {
      type: "string",
      enum: ["none", "protovalidate"],
      default: "none",
      description: "Constraint validation rules generator (none or protovalidate)",
    },
    output: {
      type: "string",
      default: "service.proto",
      description: "Output .proto file path relative to the build directory",
    },
    service: {
      type: "string",
      description: "Target a single @rpc service by short name or full ShapeId",
    },
    services: {
      type: "object",
      description: "Map of @rpc service names (or ShapeIds) to output .proto file paths",
    },
    googleApiHttp: { type: "boolean", description: "Emit `option (google.api.http)` from @http" },
    imports: { type: "array", description: "Extra .proto imports needed by @rpcOptions" },
    goPackage: {
      type: "string",
      description: "Value for `option go_package` in generated .proto files",
    },
    javaPackage: {
      type: "string",
      description: "Value for `option java_package` in generated .proto files",
    },
    javaMultipleFiles: {
      type: "boolean",
      description: "Whether to emit `option java_multiple_files = true;`",
    },
  };

  public override generate(context: CodegenContext<ProtobufCodegenOptions>): void {
    const dialect = resolveProtobufDialect(context.options.syntax ?? "proto3");
    const rpcServices = context.services.filter((s) => s.hasTrait("aspec.rpc#rpc"));
    const { service: singleServiceQuery, services: multiServicesMap } = context.options;

    if (singleServiceQuery !== undefined && multiServicesMap !== undefined) {
      throw new AspecPluginOptionsError(`Options "service" and "services" in "${ProtobufCodegen.id}" are mutually exclusive. Use only one.`);
    }

    if (multiServicesMap !== undefined) {
      const entries = Object.entries(multiServicesMap);
      if (entries.length === 0) {
        throw new AspecPluginOptionsError(`Option "services" in "${ProtobufCodegen.id}" must map at least one service to an output path.`);
      }

      for (const [serviceQuery, rawOutput] of entries) {
        if (typeof rawOutput !== "string" || rawOutput.trim().length === 0) {
          throw new AspecPluginOptionsError(`Output path for service "${serviceQuery}" in "${ProtobufCodegen.id}.services" must be a non-empty string.`);
        }
        const matched = this.resolveTargetService(serviceQuery, rpcServices);
        const protoContent = this.generateProtoForService(matched, context, dialect);
        context.emitArtifact(rawOutput.trim(), protoContent);
      }
      return;
    }

    if (singleServiceQuery !== undefined) {
      const matched = this.resolveTargetService(singleServiceQuery, rpcServices);
      const protoContent = this.generateProtoForService(matched, context, dialect);
      context.emitArtifact(context.options.output ?? "service.proto", protoContent);
      return;
    }

    if (rpcServices.length === 0) {
      return;
    }

    if (rpcServices.length > 1) {
      throw new AspecPluginOptionsError(
        `Multiple @rpc services found (${rpcServices.map((s) => s.id.toString()).join(", ")}). Use "service" or "services" in "${ProtobufCodegen.id}" options.`,
      );
    }

    const protoContent = this.generateProtoForService(rpcServices[0]!, context, dialect);
    context.emitArtifact(context.options.output ?? "service.proto", protoContent);
  }

  private resolveTargetService(query: string, availableServices: readonly ServiceShape[]): ServiceShape {
    const matches = availableServices.filter((s) => (query.includes("#") ? s.id.toString() === query : s.id.name === query));

    if (matches.length === 0) {
      const availableNames = availableServices.map((s) => s.id.toString());
      throw new AspecPluginOptionsError(
        `RPC service "${query}" not found for "${ProtobufCodegen.id}". Available @rpc services: ${availableNames.length > 0 ? availableNames.join(", ") : "none"}.`,
      );
    }

    if (matches.length > 1) {
      throw new AspecPluginOptionsError(
        `Ambiguous service name "${query}" in "${ProtobufCodegen.id}" (matches: ${matches.map((s) => s.id.toString()).join(", ")}). Use a qualified ShapeId "namespace#Name".`,
      );
    }

    return matches[0]!;
  }

  private generateProtoForService(service: ServiceShape, context: CodegenContext<ProtobufCodegenOptions>, dialect: ProtobufDialect): string {
    const pkg = service.id.namespace;
    const closure = ServiceClosure.fromService(service, context.session);

    const writer = new CodeWriter({
      indentText: "  ",
      renderImports: (imports) => {
        const header: string[] = ["// Generated by @aspec-lang/aspec-plugin-protobuf — DO NOT EDIT.", dialect.renderSyntaxHeader(), "", `package ${pkg};`];

        const protoImports = [...imports.keys()].sort();
        if (protoImports.length > 0) {
          header.push("");
          for (const imp of protoImports) {
            header.push(`import "${imp}";`);
          }
        }

        const fileOptions: string[] = [];
        if (context.options.goPackage) {
          fileOptions.push(`option go_package = "${context.options.goPackage}";`);
        }
        if (context.options.javaPackage) {
          fileOptions.push(`option java_package = "${context.options.javaPackage}";`);
        }
        if (context.options.javaMultipleFiles !== undefined) {
          fileOptions.push(`option java_multiple_files = ${context.options.javaMultipleFiles};`);
        }
        if (fileOptions.length > 0) {
          header.push("");
          header.push(...fileOptions);
        }

        return header;
      },
    });

    const typeMapper = new ProtobufTypeMapper();

    for (const path of context.options.imports ?? []) writer.addImport(path, path);
    const emitter = new ProtobufEmitter(writer, typeMapper, dialect, pkg, context.options.validation ?? "none", context.options.googleApiHttp ?? false);

    for (const shape of closure.orderedShapes) {
      if (shape.id.namespace === Prelude.namespace) continue;

      if (shape.type === "enum") {
        emitter.emitEnum(shape as EnumShape);
      } else if (shape.type === "structure") {
        emitter.emitStructure(shape as StructureShape);
      } else if (shape.type === "union") {
        emitter.emitUnion(shape as UnionShape);
      }
    }

    for (const event of serviceEvents(service)) {
      if (event.envelopeName) emitter.emitCloudEvent(event);
    }

    emitter.emitService(service);
    return `${writer.toString()}\n`;
  }
}
