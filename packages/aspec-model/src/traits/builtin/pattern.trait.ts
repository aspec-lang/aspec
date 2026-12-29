import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { StringNode, type Node } from "../../nodes";
import type { Shape } from "../../shapes";
import { Trait, type TraitValueContext } from "../trait";

export class PatternTrait extends Trait {
  public static readonly id = Prelude.id("pattern");
  public readonly id = PatternTrait.id;
  public readonly pattern: string;
  private compiled?: RegExp;

  public constructor(pattern: string, source: SourceLocation) {
    super(source);
    this.pattern = pattern;
  }

  public static fromNode(node: Node, source: SourceLocation): PatternTrait {
    const value = node.isStringNode() ? node.value : "";
    return new PatternTrait(value, source);
  }

  public override toNode(): Node {
    return new StringNode(this.pattern, this.source);
  }

  private getRegex(): RegExp {
    if (!this.compiled) {
      this.compiled = new RegExp(this.pattern);
    }
    return this.compiled;
  }

  public override validateShape(target: Shape): void {
    try {
      this.getRegex();
    } catch (err) {
      throw new AspecValidationError(
        `Expression régulière invalide "${this.pattern}" dans @pattern sur "${target.id.toString()}" : ${err instanceof Error ? err.message : String(err)}`,
        { code: "INVALID_PATTERN_REGEX", location: this.source },
      );
    }
  }

  public override validateValue(value: Node | undefined, context: TraitValueContext): void {
    if (value === undefined || !value.isStringNode()) return;

    let regex: RegExp;
    try {
      regex = this.getRegex();
    } catch {
      return; // Déjà signalé par validateShape
    }

    if (!regex.test(value.value)) {
      throw new AspecValidationError(
        `La valeur "${value.value}" de "${context.path}" dans "@${context.traitName}" ne respecte pas le motif /${this.pattern}/.`,
        { code: "PATTERN_MISMATCH", location: value.source },
      );
    }
  }
}
