import type { EnumShape, ListShape, MapShape, OperationShape, ServiceShape, SimpleShape, StructureShape, UnionShape } from "@aspec-lang/aspec-model";
import type { ServiceClosure } from "../graph";

export interface DirectedCodegen<TContext = unknown> {
  generateSimpleShape?(shape: SimpleShape, context: TContext): void | Promise<void>;
  generateEnum?(shape: EnumShape, context: TContext): void | Promise<void>;
  generateList?(shape: ListShape, context: TContext): void | Promise<void>;
  generateMap?(shape: MapShape, context: TContext): void | Promise<void>;
  generateStructure?(shape: StructureShape, context: TContext): void | Promise<void>;
  generateUnion?(shape: UnionShape, context: TContext): void | Promise<void>;
  generateOperation?(shape: OperationShape, context: TContext): void | Promise<void>;
  generateService?(shape: ServiceShape, context: TContext): void | Promise<void>;
}

export async function runDirectedCodegen<TContext>(closure: ServiceClosure, generator: DirectedCodegen<TContext>, context: TContext): Promise<void> {
  for (const shape of closure.orderedShapes) {
    switch (shape.type) {
      case "string":
      case "integer":
      case "long":
      case "float":
      case "double":
      case "boolean":
      case "timestamp":
      case "blob":
      case "document":
        await generator.generateSimpleShape?.(shape as SimpleShape, context);
        break;
      case "enum":
        await generator.generateEnum?.(shape as EnumShape, context);
        break;
      case "list":
        await generator.generateList?.(shape as ListShape, context);
        break;
      case "map":
        await generator.generateMap?.(shape as MapShape, context);
        break;
      case "structure":
        await generator.generateStructure?.(shape as StructureShape, context);
        break;
      case "union":
        await generator.generateUnion?.(shape as UnionShape, context);
        break;
      case "operation":
        await generator.generateOperation?.(shape as OperationShape, context);
        break;
      case "service":
        await generator.generateService?.(shape as ServiceShape, context);
        break;
    }
  }
}
