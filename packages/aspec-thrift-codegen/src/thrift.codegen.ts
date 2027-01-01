import { AspecPluginOptionsError, Codegen, type CodegenContext, type PluginSchema } from "@aspec-lang/aspec-codegen";
import type { ServiceShape } from "@aspec-lang/aspec-model";
import { ThriftEmitter } from "./thrift.emitter";

export interface ThriftCodegenOptions extends Record<string, unknown> {
  readonly output: string;
  readonly service?: string;
  readonly services?: Readonly<Record<string, unknown>>;
  readonly namespaces?: Readonly<Record<string, unknown>>;
}

export class ThriftCodegen extends Codegen<ThriftCodegenOptions> {
  public static override readonly id = "aspec-thrift";

  public static override readonly schema: PluginSchema = {
    output: { type: "string", default: "service.thrift", description: "Output file" },
    service: { type: "string", description: "Only this @rpc service" },
    services: { type: "object", description: "Map of service names to output files" },
    namespaces: { type: "object", description: "Namespace per language, e.g. { go: shop }" },
  };

  public override generate(context: CodegenContext<ThriftCodegenOptions>): void {
    const { service, services, output, namespaces = {} } = context.options;
    const available = context.services.filter((s) => s.hasTrait("aspec.rpc#rpc"));

    if (service !== undefined && services !== undefined) {
      throw new AspecPluginOptionsError(`Options "service" and "services" are mutually exclusive.`);
    }

    const pick = (query: string): ServiceShape => {
      const matches = available.filter((s) => s.id.toString() === query || s.id.name === query);
      if (matches.length !== 1) throw new AspecPluginOptionsError(`"${query}" matches ${matches.length} @rpc services, expected 1.`);
      return matches[0]!;
    };
    const emit = (target: ServiceShape, path: string) => context.emitArtifact(path, new ThriftEmitter().emit(target, context.session, namespaces));

    if (services !== undefined) {
      const entries = Object.entries(services);
      if (entries.length === 0) throw new AspecPluginOptionsError(`Option "services" must list at least one service.`);
      for (const [name, path] of entries) {
        if (typeof path !== "string" || !path.trim()) throw new AspecPluginOptionsError(`"${name}" needs an output file path.`);
        emit(pick(name), path.trim());
      }
      return;
    }

    if (service !== undefined) return emit(pick(service), output);
    if (available.length > 1) throw new AspecPluginOptionsError(`Multiple @rpc services: use "service" or "services".`);
    if (available[0]) emit(available[0], output);
  }
}
