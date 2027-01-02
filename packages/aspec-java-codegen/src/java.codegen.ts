import {
    AspecPluginOptionsError,
    Codegen,
    ServiceClosure,
    serviceEvents,
    type CodegenContext,
    type PluginSchema,
    type ServiceEvent,
} from "@aspec-lang/aspec-codegen";
import type { EnumShape, Shape, StructureShape, UnionShape } from "@aspec-lang/aspec-model";
import { emitApiException, emitException, emitOperations, operationsOf } from "./api";
import { JavaContext, type JavaOptions } from "./context";
import { emitEvent, emitExternalization } from "./events";
import { emitEnum, emitRecord, emitUnion, emitValueObject } from "./model";
import { emitModules } from "./modulith";
import { isValueObject } from "./types";
import { bindingsOf, emitController, emitWebSupport } from "./web";

export * from "./context";

export class JavaCodegen extends Codegen<JavaOptions> {
  public static override readonly id = "aspec-java";

  public static override readonly schema: PluginSchema = {
    basePackage: { type: "string", required: true, description: "Package of your application class" },
    target: { type: "string", enum: ["java", "spring-boot", "spring-modulith"], default: "spring-modulith", description: "What to generate" },
    validation: { type: "string", enum: ["jakarta", "value-objects", "hybrid"], default: "hybrid", description: "Validation style" },
    output: { type: "string", default: "java", description: "Source folder, inside the build folder" },
    modules: { type: "object", description: "Module name per namespace" },
  };

  public override generate(context: CodegenContext<JavaOptions>): void {
    if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(context.options.basePackage)) {
      throw new AspecPluginOptionsError(`Option "basePackage" must be a lowercase Java package.`);
    }
    const ctx = new JavaContext(context);
    const shapes = new Map<string, Shape>();
    const events = new Map<string, ServiceEvent>();
    const errors = new Map<string, StructureShape>();
    const packages = new Set<string>();
    const serviceModules = new Set<string>();

    for (const service of context.services) {
      for (const shape of ServiceClosure.fromService(service, context.session).orderedShapes) {
        if (shape.id.namespace !== "aspec.prelude") shapes.set(shape.id.toString(), shape);
      }
      for (const event of serviceEvents(service)) events.set(event.shape.id.toString(), event);
      for (const operation of operationsOf(service)) {
        for (const error of operation.errors) errors.set(error.id.toString(), error.target as StructureShape);
      }
      serviceModules.add(ctx.module(service.id.namespace));
    }

    for (const [id, shape] of shapes) {
      if (events.has(id)) continue;
      const generated = shape.type === "structure" || shape.type === "enum" || shape.type === "union" || isValueObject(shape, ctx);
      if (!generated) continue;

      if (shape.type === "structure") emitRecord(shape as StructureShape, ctx);
      else if (shape.type === "enum") emitEnum(shape as EnumShape, ctx);
      else if (shape.type === "union") emitUnion(shape as UnionShape, ctx);
      else emitValueObject(shape, ctx);
      packages.add(ctx.packageOf(shape));
    }

    for (const event of events.values()) {
      emitEvent(event, ctx);
      packages.add(ctx.packageOf(event.shape));
    }

    emitApiException(ctx);
    packages.add(`${ctx.base}.aspec`);
    for (const error of errors.values()) emitException(error, ctx);

    let hasWeb = false;
    for (const service of context.services) {
      if (operationsOf(service).length === 0) continue;
      emitOperations(service, ctx);
      packages.add(`${ctx.base}.${ctx.module(service.id.namespace)}.api`);
      if (ctx.spring && bindingsOf(service).length > 0) {
        emitController(service, ctx);
        hasWeb = true;
      }
    }
    if (hasWeb) emitWebSupport(ctx);

    emitExternalization([...events.values()], ctx);
    if (ctx.modulith && [...events.values()].some((e) => e.envelopeName)) packages.add(`${ctx.base}.messaging`);

    // Modules without a service hold shared types: they are open to the others.
    const all = [...packages].map((p) => p.slice(ctx.base.length + 1).split(".")[0]!);
    emitModules(packages, new Set(all.filter((m) => m === "aspec" || !serviceModules.has(m))), ctx);
  }
}
