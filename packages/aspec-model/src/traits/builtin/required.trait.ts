import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { Trait, type TraitValueContext } from "..";

export class RequiredTrait extends Trait {
  public static readonly id = Prelude.id("required");
  public readonly id = RequiredTrait.id;

  public constructor(source: SourceLocation) {
    super(source);
  }

  public static fromNode(_node: Node, source: SourceLocation): RequiredTrait {
    return new RequiredTrait(source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }

  public override validateValue(value: Node | undefined, context: TraitValueContext): void {
    if (value === undefined || value.isNullNode()) {
      const propLabel = context.path || context.targetShape.id.member || context.targetShape.id.name;
      throw new AspecValidationError(`Propriété obligatoire "${propLabel}" manquante dans "@${context.traitName}".`, {
        code: "MISSING_REQUIRED_TRAIT_MEMBER",
        location: value?.source ?? context.containerLocation,
      });
    }
  }
}
