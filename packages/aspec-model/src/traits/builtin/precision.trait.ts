import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import type { Shape } from "../../shapes";
import { Trait } from "../trait";

export class PrecisionTrait extends Trait {
  public static readonly id = Prelude.id("precision");
  public readonly id = PrecisionTrait.id;
  public readonly digits: number;
  public readonly scale: number;
  private readonly rawNode: Node;

  public constructor(digits: number, scale: number, rawNode: Node, source: SourceLocation) {
    super(source);
    this.digits = digits;
    this.scale = scale;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): PrecisionTrait {
    if (!node.isObjectNode()) {
      return new PrecisionTrait(0, 0, node, source);
    }
    const digitsNode = node.getMember("digits");
    const scaleNode = node.getMember("scale");
    const digits = digitsNode?.isNumberNode() ? digitsNode.value : 0;
    const scale = scaleNode?.isNumberNode() ? scaleNode.value : 0;
    return new PrecisionTrait(digits, scale, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (!Number.isInteger(this.digits) || this.digits < 1) {
      throw new AspecValidationError(`The "digits" field (${this.digits}) of @precision on "${target.id.toString()}" must be an integer >= 1.`, {
        code: "INVALID_PRECISION",
        location: this.source,
      });
    }

    if (!Number.isInteger(this.scale) || this.scale < 0 || this.scale > this.digits) {
      throw new AspecValidationError(
        `The "scale" field (${this.scale}) of @precision on "${target.id.toString()}" must be between 0 and digits (${this.digits}).`,
        { code: "INVALID_PRECISION", location: this.source },
      );
    }
  }
}
