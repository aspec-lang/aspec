import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, StringNode, type Node } from "../../nodes";
import { matchesTraitSelector } from "../../validation/selector";
import { Trait, type TraitValueContext } from "../trait";

export class ReferenceTrait extends Trait {
  public static readonly id = Prelude.id("reference");
  public readonly id = ReferenceTrait.id;
  public readonly selector?: string;
  private readonly rawNode: Node;

  public constructor(selector: string | undefined, rawNode: Node, source: SourceLocation) {
    super(source);
    this.selector = selector;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): ReferenceTrait {
    if (!node.isObjectNode()) {
      return new ReferenceTrait(undefined, node, source);
    }
    const selNode = node.getMember("selector");
    const selector = selNode?.isStringNode() ? selNode.value : undefined;
    return new ReferenceTrait(selector, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateValue(value: Node | undefined, context: TraitValueContext): void {
    if (value === undefined || !value.isStringNode()) return;

    const rawRef = value.value;
    const hostFile = context.hostShape.source.file ?? "";
    const resolvedShape = context.session.resolveInFile(hostFile, rawRef);

    if (!resolvedShape) {
      throw new AspecValidationError(`La référence "${rawRef}" dans "${context.path}" de "@${context.traitName}" est introuvable.`, {
        code: "UNRESOLVED_SHAPE_REFERENCE",
        location: value.source,
      });
    }

    if (this.selector && !matchesTraitSelector(this.selector, resolvedShape, context.session)) {
      throw new AspecValidationError(
        `La shape "${resolvedShape.id.toString()}" (type "${resolvedShape.type}") référencée par "${context.path}" dans "@${context.traitName}" ne correspond pas au sélecteur "${this.selector}".`,
        { code: "INVALID_REFERENCE_TARGET", location: value.source },
      );
    }
  }
}
