import { AspecErrors, AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { AggregateShape, EnumShape, type Shape } from "../../shapes";
import { Trait } from "../trait";
import { FieldTrait } from "./field.trait";

export class ReservedTrait extends Trait {
  public static readonly id = Prelude.id("reserved");
  public readonly id = ReservedTrait.id;
  public readonly numbers: readonly number[];
  public readonly names: readonly string[];
  private readonly rawNode: Node;

  public constructor(config: { numbers?: readonly number[]; names?: readonly string[] }, rawNode: Node, source: SourceLocation) {
    super(source);
    this.numbers = Object.freeze([...(config.numbers ?? [])]);
    this.names = Object.freeze([...(config.names ?? [])]);
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): ReservedTrait {
    if (!node.isObjectNode()) {
      return new ReservedTrait({}, node, source);
    }
    const numsNode = node.getMember("numbers");
    const namesNode = node.getMember("names");

    const numbers = numsNode?.isArrayNode() ? numsNode.elements.filter((el) => el.isNumberNode()).map((el) => el.value) : [];
    const names = namesNode?.isArrayNode() ? namesNode.elements.filter((el) => el.isStringNode()).map((el) => el.value) : [];

    return new ReservedTrait({ numbers, names }, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    const reservedNumbers = new Set(this.numbers);
    const reservedNames = new Set(this.names);
    const errors: AspecValidationError[] = [];

    if (target instanceof AggregateShape) {
      for (const member of target.members.values()) {
        const fieldTrait = member.getTrait(FieldTrait);
        const wireName = fieldTrait?.name ?? member.memberName;

        if (reservedNames.has(member.memberName) || reservedNames.has(wireName)) {
          errors.push(
            new AspecValidationError(`Le membre "${member.id.toString()}" utilise un nom réservé par @reserved sur "${target.id.toString()}".`, {
              code: "RESERVED_FIELD_NAME",
              location: member.source,
            }),
          );
        }

        if (fieldTrait?.number !== undefined && reservedNumbers.has(fieldTrait.number)) {
          errors.push(
            new AspecValidationError(
              `Le membre "${member.id.toString()}" utilise le numéro ${fieldTrait.number} réservé par @reserved sur "${target.id.toString()}".`,
              { code: "RESERVED_FIELD_NUMBER", location: fieldTrait.source },
            ),
          );
        }
      }
    } else if (target instanceof EnumShape) {
      for (const entry of target.entries.values()) {
        if (reservedNames.has(entry.name) || reservedNames.has(entry.value)) {
          errors.push(
            new AspecValidationError(`L'entrée d'énumération "${entry.name}" utilise un nom réservé par @reserved sur "${target.id.toString()}".`, {
              code: "RESERVED_FIELD_NAME",
              location: entry.source,
            }),
          );
        }
      }
    }

    if (errors.length === 1) throw errors[0]!;
    if (errors.length > 1) throw new AspecErrors(errors);
  }
}
