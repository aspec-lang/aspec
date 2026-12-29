import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import type { Shape } from "../../shapes";
import { Trait } from "../trait";

const MIN_FIELD_NUMBER = 1;
const MAX_FIELD_NUMBER = 536870911;
const RESERVED_RANGE_START = 19000;
const RESERVED_RANGE_END = 19999;

export class FieldTrait extends Trait {
  public static readonly id = Prelude.id("field");
  public readonly id = FieldTrait.id;
  public readonly number?: number;
  public readonly name?: string;
  public readonly aliases: readonly string[];
  private readonly rawNode: Node;

  public constructor(config: { number?: number; name?: string; aliases?: readonly string[] }, rawNode: Node, source: SourceLocation) {
    super(source);
    this.number = config.number;
    this.name = config.name;
    this.aliases = Object.freeze([...(config.aliases ?? [])]);
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): FieldTrait {
    if (!node.isObjectNode()) {
      return new FieldTrait({}, node, source);
    }
    const numNode = node.getMember("number");
    const nameNode = node.getMember("name");
    const aliasesNode = node.getMember("aliases");

    const aliases = aliasesNode?.isArrayNode() ? aliasesNode.elements.filter((el) => el.isStringNode()).map((el) => el.value) : [];

    return new FieldTrait(
      {
        number: numNode?.isNumberNode() ? numNode.value : undefined,
        name: nameNode?.isStringNode() ? nameNode.value : undefined,
        aliases,
      },
      node,
      source,
    );
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (this.number === undefined) return;

    if (!Number.isInteger(this.number) || this.number < MIN_FIELD_NUMBER || this.number > MAX_FIELD_NUMBER) {
      throw new AspecValidationError(
        `Le numéro de champ ${this.number} dans @field sur "${target.id.toString()}" doit être compris entre ${MIN_FIELD_NUMBER} et ${MAX_FIELD_NUMBER}.`,
        { code: "INVALID_FIELD_NUMBER", location: this.source },
      );
    }

    if (this.number >= RESERVED_RANGE_START && this.number <= RESERVED_RANGE_END) {
      throw new AspecValidationError(
        `Le numéro de champ ${this.number} dans @field sur "${target.id.toString()}" est dans la plage réservée (${RESERVED_RANGE_START}..${RESERVED_RANGE_END}).`,
        { code: "RESERVED_SYSTEM_FIELD_NUMBER", location: this.source },
      );
    }
  }
}
