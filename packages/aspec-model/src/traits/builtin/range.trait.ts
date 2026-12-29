import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import type { Shape } from "../../shapes";
import { Trait, type TraitValueContext } from "..";

export class RangeTrait extends Trait {
  public static readonly id = Prelude.id("range");
  public readonly id = RangeTrait.id;
  public readonly min?: number;
  public readonly max?: number;
  public readonly exclusiveMin?: number;
  public readonly exclusiveMax?: number;
  private readonly rawNode: Node;

  public constructor(
    bounds: {
      min?: number;
      max?: number;
      exclusiveMin?: number;
      exclusiveMax?: number;
    },
    rawNode: Node,
    source: SourceLocation,
  ) {
    super(source);
    this.min = bounds.min;
    this.max = bounds.max;
    this.exclusiveMin = bounds.exclusiveMin;
    this.exclusiveMax = bounds.exclusiveMax;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): RangeTrait {
    if (!node.isObjectNode()) {
      return new RangeTrait({}, node, source);
    }
    const num = (k: string) => {
      const m = node.getMember(k);
      return m?.isNumberNode() ? m.value : undefined;
    };
    return new RangeTrait(
      {
        min: num("min"),
        max: num("max"),
        exclusiveMin: num("exclusiveMin"),
        exclusiveMax: num("exclusiveMax"),
      },
      node,
      source,
    );
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (this.min !== undefined && this.max !== undefined && this.min > this.max) {
      throw new AspecValidationError(`La borne "min" (${this.min}) de @range sur "${target.id.toString()}" dépasse "max" (${this.max}).`, {
        code: "INVALID_RANGE_BOUNDS",
        location: this.source,
      });
    }
  }

  public override validateValue(value: Node | undefined, context: TraitValueContext): void {
    if (value === undefined || !value.isNumberNode()) return;
    const n = value.value;

    if (this.min !== undefined && n < this.min) {
      throw new AspecValidationError(`La valeur ${n} de "${context.path}" dans "@${context.traitName}" est inférieure au minimum (${this.min}).`, {
        code: "RANGE_UNDERFLOW",
        location: value.source,
      });
    }
    if (this.max !== undefined && n > this.max) {
      throw new AspecValidationError(`La valeur ${n} de "${context.path}" dans "@${context.traitName}" dépasse le maximum (${this.max}).`, {
        code: "RANGE_OVERFLOW",
        location: value.source,
      });
    }
    if (this.exclusiveMin !== undefined && n <= this.exclusiveMin) {
      throw new AspecValidationError(
        `La valeur ${n} de "${context.path}" dans "@${context.traitName}" doit être strictement supérieure à ${this.exclusiveMin}.`,
        { code: "RANGE_UNDERFLOW", location: value.source },
      );
    }
    if (this.exclusiveMax !== undefined && n >= this.exclusiveMax) {
      throw new AspecValidationError(
        `La valeur ${n} de "${context.path}" dans "@${context.traitName}" doit être strictement inférieure à ${this.exclusiveMax}.`,
        { code: "RANGE_OVERFLOW", location: value.source },
      );
    }
  }
}
