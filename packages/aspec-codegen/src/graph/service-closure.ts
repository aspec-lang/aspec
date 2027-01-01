import {
  EnumShape,
  ListShape,
  MapShape,
  OperationShape,
  Prelude,
  ServiceShape,
  SimpleShape,
  StructureShape,
  UnionShape,
  type ModelSession,
  type Shape,
} from "@aspec-lang/aspec-model";

const SIMPLE_TYPES = new Set(["string", "integer", "long", "float", "double", "boolean", "timestamp", "blob", "document"]);

export class ServiceClosure {
  private readonly $service: ServiceShape;
  private readonly $shapes: ReadonlyMap<string, Shape>;
  private readonly $orderedShapes: readonly Shape[];
  private readonly $recursiveShapeIds: ReadonlySet<string>;

  private constructor(service: ServiceShape, shapes: ReadonlyMap<string, Shape>, orderedShapes: readonly Shape[], recursiveShapeIds: ReadonlySet<string>) {
    this.$service = service;
    this.$shapes = shapes;
    this.$orderedShapes = orderedShapes;
    this.$recursiveShapeIds = recursiveShapeIds;
  }

  public get service(): ServiceShape {
    return this.$service;
  }

  public get shapes(): ReadonlyMap<string, Shape> {
    return this.$shapes;
  }

  public get orderedShapes(): readonly Shape[] {
    return this.$orderedShapes;
  }

  public get recursiveShapeIds(): ReadonlySet<string> {
    return this.$recursiveShapeIds;
  }

  public get operations(): OperationShape[] {
    return this.$orderedShapes.filter((s): s is OperationShape => s.type === "operation");
  }

  public get structures(): StructureShape[] {
    return this.$orderedShapes.filter((s): s is StructureShape => s.type === "structure");
  }

  public get unions(): UnionShape[] {
    return this.$orderedShapes.filter((s): s is UnionShape => s.type === "union");
  }

  public get lists(): ListShape[] {
    return this.$orderedShapes.filter((s): s is ListShape => s.type === "list");
  }

  public get maps(): MapShape[] {
    return this.$orderedShapes.filter((s): s is MapShape => s.type === "map");
  }

  public get enums(): EnumShape[] {
    return this.$orderedShapes.filter((s): s is EnumShape => s.type === "enum");
  }

  public get simpleShapes(): SimpleShape[] {
    return this.$orderedShapes.filter((s): s is SimpleShape => SIMPLE_TYPES.has(s.type));
  }

  public isRecursive(shape: Shape | string): boolean {
    const id = typeof shape === "string" ? shape : shape.id.toString();
    return this.$recursiveShapeIds.has(id);
  }

  public static fromService(service: ServiceShape, _session: ModelSession, options: { readonly includePreludeSimpleTypes?: boolean } = {}): ServiceClosure {
    const visited = new Map<string, Shape>();
    const activeStack = new Set<string>();
    const recursiveIds = new Set<string>();
    const ordered: Shape[] = [];

    const visit = (shape: Shape | undefined): void => {
      if (!shape) return;
      const id = shape.id.toString();

      if (!options.includePreludeSimpleTypes && shape.id.namespace === Prelude.namespace && SIMPLE_TYPES.has(shape.type)) {
        return;
      }

      if (activeStack.has(id)) {
        recursiveIds.add(id);
        return;
      }

      if (visited.has(id)) {
        return;
      }

      visited.set(id, shape);
      activeStack.add(id);

      if (shape.type === "service") {
        for (const opRef of (shape as ServiceShape).operations) {
          visit(opRef.target);
        }
        for (const ref of (shape as ServiceShape).events) visit(ref.target);
      } else if (shape.type === "operation") {
        const op = shape as OperationShape;
        visit(op.input?.target);
        visit(op.output?.target);
        for (const errRef of op.errors) {
          visit(errRef.target);
        }
      } else if (shape.type === "structure" || shape.type === "union") {
        const agg = shape as StructureShape | UnionShape;
        for (const member of agg.members.values()) {
          visit(member.target.target);
        }
      } else if (shape.type === "list") {
        const list = shape as ListShape;
        if (list.hasMember("member")) {
          visit(list.member.target.target);
        }
      } else if (shape.type === "map") {
        const map = shape as MapShape;
        if (map.hasMember("key")) visit(map.key.target.target);
        if (map.hasMember("value")) visit(map.value.target.target);
      }

      activeStack.delete(id);
      ordered.push(shape);
    };

    visit(service);

    return new ServiceClosure(service, visited, Object.freeze(ordered), recursiveIds);
  }
}
