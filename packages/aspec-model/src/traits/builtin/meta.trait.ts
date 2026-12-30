import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude, type ModelSession } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { ShapeId, type Shape } from "../../shapes";
import { matchesTraitSelector } from "../../validation/selector";
import { Trait } from "..";

export class MetaTrait extends Trait {
  public static readonly id = Prelude.id("trait");
  public readonly id = MetaTrait.id;
  public readonly selector?: string;
  public readonly conflicts: readonly string[];
  private readonly rawNode: Node;

  public constructor(selector: string | undefined, conflicts: readonly string[], rawNode: Node, source: SourceLocation) {
    super(source);
    this.selector = selector;
    this.conflicts = Object.freeze([...conflicts]);
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): MetaTrait {
    if (!node.isObjectNode()) {
      return new MetaTrait(undefined, [], node, source);
    }

    const selNode = node.getMember("selector");
    const selector = selNode?.isStringNode() ? selNode.value : undefined;

    const conflicts: string[] = [];
    const confNode = node.getMember("conflicts");
    if (confNode?.isArrayNode()) {
      for (const el of confNode.elements) {
        if (el.isStringNode()) {
          conflicts.push(el.value);
        }
      }
    }

    return new MetaTrait(selector, conflicts, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public get contextual(): boolean {
    const node = this.rawNode.isObjectNode() ? this.rawNode.getMember("contextual") : undefined;
    return node?.isBooleanNode() ? node.value : false;
  }

  /**
   * Valide l'application d'un trait défini avec `@trait` sur une `targetShape`.
   */
  public validateApplication(appliedTrait: Trait, traitDefShape: Shape, targetShape: Shape, session: ModelSession): void {
    // 1. Vérifier le sélecteur
    if (this.selector && !matchesTraitSelector(this.selector, targetShape, session)) {
      throw new AspecValidationError(
        `Trait "@${appliedTrait.id.name}" cannot be applied to "${targetShape.id.toString()}" (type "${targetShape.type}"). Expected selector: "${this.selector}".`,
        { code: "INVALID_TRAIT_TARGET", location: appliedTrait.source },
      );
    }

    // 2. Vérifier les conflits
    for (const conflictRaw of this.conflicts) {
      const conflictId = ShapeId.resolve(conflictRaw, traitDefShape.id.namespace);
      const present = targetShape.getTrait(conflictId);
      if (present) {
        throw new AspecValidationError(`Trait "@${appliedTrait.id.name}" conflicts with "@${present.id.name}" on "${targetShape.id.toString()}".`, {
          code: "CONFLICTING_TRAITS",
          location: present.source,
        });
      }
    }
  }
}
