import { OperationShape, ShapeId, StringNode, Trait, type ModelSession, type Node, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";

export class LookupTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.composition", "lookup");
  public readonly id = LookupTrait.id;
  public readonly entity: string;

  public constructor(entity: string, source: SourceLocation) {
    super(source);
    this.entity = entity;
  }

  public static fromNode(node: Node, source: SourceLocation): LookupTrait {
    return new LookupTrait(node.isStringNode() ? node.value : "", source);
  }

  public override toNode(): Node {
    return new StringNode(this.entity, this.source);
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (target.type !== "operation") return;
    const operation = target as OperationShape;

    if (this.entity.trim().length === 0) {
      throw new AspecValidationError(`The entity name in @lookup on "${operation.id.toString()}" cannot be empty.`, {
        code: "INVALID_LOOKUP_ENTITY",
        location: this.source,
      });
    }

    if (operation.input?.target?.type !== "structure" || operation.output?.target?.type !== "structure") {
      throw new AspecValidationError(`Operation "${operation.id.toString()}" marked @lookup must define both "input" and "output" structures.`, {
        code: "INVALID_LOOKUP_SIGNATURE",
        location: this.source,
      });
    }

    for (const shape of session.getAllShapes().values()) {
      if (shape === operation || shape.type !== "operation") continue;
      const otherLookup = (shape as OperationShape).getTrait(LookupTrait);
      if (otherLookup && otherLookup.entity === this.entity) {
        throw new AspecValidationError(`Duplicate @lookup("${this.entity}") on "${operation.id.toString()}" (already defined on "${shape.id.toString()}").`, {
          code: "DUPLICATE_ENTITY_LOOKUP",
          location: this.source,
        });
      }
    }
  }
}
