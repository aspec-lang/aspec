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
    return this.$orderedShapes.filter((s): s is OperationShape => s instanceof OperationShape);
  }

  public get structures(): StructureShape[] {
    return this.$orderedShapes.filter((s): s is StructureShape => s instanceof StructureShape);
  }

  public get unions(): UnionShape[] {
    return this.$orderedShapes.filter((s): s is UnionShape => s instanceof UnionShape);
  }

  public get lists(): ListShape[] {
    return this.$orderedShapes.filter((s): s is ListShape => s instanceof ListShape);
  }

  public get maps(): MapShape[] {
    return this.$orderedShapes.filter((s): s is MapShape => s instanceof MapShape);
  }

  public get enums(): EnumShape[] {
    return this.$orderedShapes.filter((s): s is EnumShape => s instanceof EnumShape);
  }

  public get simpleShapes(): SimpleShape[] {
    return this.$orderedShapes.filter((s): s is SimpleShape => s instanceof SimpleShape);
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

      if (!options.includePreludeSimpleTypes && shape.id.namespace === Prelude.namespace && shape instanceof SimpleShape) {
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

      if (shape instanceof ServiceShape) {
        for (const opRef of shape.operations) {
          visit(opRef.target);
        }
      } else if (shape instanceof OperationShape) {
        visit(shape.input?.target);
        visit(shape.output?.target);
        for (const errRef of shape.errors) {
          visit(errRef.target);
        }
      } else if (shape instanceof StructureShape || shape instanceof UnionShape) {
        for (const member of shape.members.values()) {
          visit(member.target.target);
        }
      } else if (shape instanceof ListShape) {
        if (shape.hasMember("member")) {
          visit(shape.member.target.target);
        }
      } else if (shape instanceof MapShape) {
        if (shape.hasMember("key")) visit(shape.key.target.target);
        if (shape.hasMember("value")) visit(shape.value.target.target);
      }

      activeStack.delete(id);
      ordered.push(shape);
    };

    visit(service);

    return new ServiceClosure(service, visited, Object.freeze(ordered), recursiveIds);
  }
}
