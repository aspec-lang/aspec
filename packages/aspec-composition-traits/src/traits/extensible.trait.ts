import { EntityTrait, MemberShape, ObjectNode, ShapeId, StructureShape, Trait, type ModelSession, type Node, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";

export class ExtensibleTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.composition", "extensible");
  public readonly id = ExtensibleTrait.id;

  public constructor(source: SourceLocation) {
    super(source);
  }

  public static fromNode(_node: Node, source: SourceLocation): ExtensibleTrait {
    return new ExtensibleTrait(source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (target.type === "structure") {
      if (!target.hasTrait(EntityTrait)) {
        throw new AspecValidationError(`Structure "${target.id.toString()}" marked @extensible must also be marked with "@entity".`, {
          code: "EXTENSIBLE_REQUIRES_ENTITY",
          location: this.source,
        });
      }
      return;
    }

    if (target.type === "member") {
      const member = target as MemberShape;
      const parent = session.getShape(member.container);
      if (parent?.type === "structure" && !(parent as StructureShape).hasTrait(ExtensibleTrait)) {
        throw new AspecValidationError(
          `Member "${member.id.toString()}" cannot be marked @extensible because enclosing structure "${parent.id.toString()}" is not marked with "@extensible".`,
          { code: "EXTENSIBLE_SLOT_OUTSIDE_EXTENSIBLE_STRUCTURE", location: this.source },
        );
      }
    }
  }
}
