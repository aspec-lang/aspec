import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import type { Shape } from "../../shapes";
import { Trait, type TraitValueContext } from "..";

export class LengthTrait extends Trait {
  public static readonly id = Prelude.id("length");
  public readonly id = LengthTrait.id;
  public readonly min?: number;
  public readonly max?: number;
  private readonly rawNode: Node;

  public constructor(min: number | undefined, max: number | undefined, rawNode: Node, source: SourceLocation) {
    super(source);
    this.min = min;
    this.max = max;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): LengthTrait {
    if (!node.isObjectNode()) {
      return new LengthTrait(undefined, undefined, node, source);
    }
    const minNode = node.getMember("min");
    const maxNode = node.getMember("max");
    return new LengthTrait(minNode?.isNumberNode() ? minNode.value : undefined, maxNode?.isNumberNode() ? maxNode.value : undefined, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (this.min !== undefined && this.min < 0) {
      throw new AspecValidationError(`La borne "min" de @length sur "${target.id.toString()}" ne peut pas être négative (${this.min}).`, {
        code: "INVALID_LENGTH_BOUNDS",
        location: this.source,
      });
    }
    if (this.min !== undefined && this.max !== undefined && this.min > this.max) {
      throw new AspecValidationError(`La borne "min" (${this.min}) de @length sur "${target.id.toString()}" dépasse "max" (${this.max}).`, {
        code: "INVALID_LENGTH_BOUNDS",
        location: this.source,
      });
    }
  }

  public override validateValue(value: Node | undefined, context: TraitValueContext): void {
    if (value === undefined || value.isNullNode()) return;

    let size: number | undefined;
    if (value.isStringNode()) size = value.value.length;
    else if (value.isArrayNode()) size = value.elements.length;
    else if (value.isObjectNode()) size = value.members.size;

    if (size === undefined) return;

    if (this.min !== undefined && size < this.min) {
      throw new AspecValidationError(`La longueur de "${context.path}" dans "@${context.traitName}" est ${size} (minimum attendu : ${this.min}).`, {
        code: "LENGTH_TOO_SHORT",
        location: value.source,
      });
    }
    if (this.max !== undefined && size > this.max) {
      throw new AspecValidationError(`La longueur de "${context.path}" dans "@${context.traitName}" est ${size} (maximum autorisé : ${this.max}).`, {
        code: "LENGTH_TOO_LONG",
        location: value.source,
      });
    }
  }
}
