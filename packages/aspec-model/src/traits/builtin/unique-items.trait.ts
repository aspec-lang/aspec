import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { Trait, type TraitValueContext } from "../trait";

export class UniqueItemsTrait extends Trait {
  public static readonly id = Prelude.id("uniqueItems");
  public readonly id = UniqueItemsTrait.id;

  public constructor(source: SourceLocation) {
    super(source);
  }

  public static fromNode(_node: Node, source: SourceLocation): UniqueItemsTrait {
    return new UniqueItemsTrait(source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }

  public override validateValue(value: Node | undefined, context: TraitValueContext): void {
    if (value === undefined || !value.isArrayNode()) return;

    const seen = new Set<string>();
    for (const element of value.elements) {
      const fingerprint = JSON.stringify(element.toJson());
      if (seen.has(fingerprint)) {
        throw new AspecValidationError(`Élément en double détecté dans "${context.path}" de "@${context.traitName}" (contrainte @uniqueItems).`, {
          code: "DUPLICATE_LIST_ITEM",
          location: element.source,
        });
      }
      seen.add(fingerprint);
    }
  }
}
