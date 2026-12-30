import { AspecValidationError } from "@aspec-lang/aspec-utils";
import { AggregateShape, type Shape } from "../shapes";
import { FieldTrait } from "../traits";
import type { ShapeValidator } from "./validator";

/** Deux membres d'une même structure ou union ne peuvent pas porter le même `@field(number)`. */
export class DuplicateFieldNumberValidator implements ShapeValidator {
  public readonly name = "DuplicateFieldNumberValidator";

  public validate(shape: Shape): readonly AspecValidationError[] {
    if (!(shape instanceof AggregateShape)) return [];

    const errors: AspecValidationError[] = [];
    const owners = new Map<number, string>();

    for (const member of shape.members.values()) {
      const number = member.getTrait(FieldTrait)?.number;
      if (number === undefined) continue;

      const owner = owners.get(number);
      if (owner) {
        errors.push(
          new AspecValidationError(
            `Field number ${number} is used by both "${owner}" and "${member.memberName}" in "${shape.id.toString()}". Override it with a local @field.`,
            { code: "DUPLICATE_FIELD_NUMBER", location: member.source },
          ),
        );
      } else {
        owners.set(number, member.memberName);
      }
    }

    return errors;
  }
}
