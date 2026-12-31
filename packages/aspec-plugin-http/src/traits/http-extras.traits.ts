import { ListShape, MemberShape, ObjectNode, ShapeId, Trait, type Node, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";

const FILTERABLE_TYPES = new Set(["string", "integer", "long", "float", "double", "boolean", "timestamp", "enum"]);

export class HttpExtensionsTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.http", "httpExtensions");
  public readonly id = HttpExtensionsTrait.id;

  public constructor(
    private readonly node: Node,
    source: SourceLocation,
  ) {
    super(source);
  }

  public static fromNode(node: Node, source: SourceLocation): HttpExtensionsTrait {
    return new HttpExtensionsTrait(node, source);
  }

  public override toNode(): Node {
    return this.node;
  }

  public override validateShape(target: Shape): void {
    if (!this.node.isObjectNode()) return;
    for (const key of this.node.members.keys()) {
      if (!key.startsWith("x-")) {
        throw new AspecValidationError(`Extension "${key}" on "${target.id.toString()}" must start with "x-".`, {
          code: "INVALID_HTTP_EXTENSION",
          location: this.source,
        });
      }
    }
  }
}

export class FilterableTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.http", "filterable");
  public readonly id = FilterableTrait.id;

  public constructor(source: SourceLocation) {
    super(source);
  }

  public static fromNode(_node: Node, source: SourceLocation): FilterableTrait {
    return new FilterableTrait(source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (!(target instanceof MemberShape)) return;
    let type = target.target.target;
    if (type instanceof ListShape && type.hasMember("member")) type = type.member.target.target;

    if (type && !FILTERABLE_TYPES.has(type.type)) {
      throw new AspecValidationError(`@filterable member "${target.id.toString()}" must be a scalar, an enum or a list of them.`, {
        code: "INVALID_FILTERABLE_TYPE",
        location: this.source,
      });
    }
  }
}
