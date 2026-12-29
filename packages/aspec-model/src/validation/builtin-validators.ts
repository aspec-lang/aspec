import { AspecErrors, AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import type { Shape } from "../shapes";
import { MetaTrait } from "../traits";
import type { ShapeValidator } from "./validator";

export class TraitValidator implements ShapeValidator {
  public readonly name = "TraitValidator";

  public validate(shape: Shape, session: ModelSession): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    for (const trait of shape.traits.values()) {
      const traitShape = session.getShape(trait.id);

      if (!traitShape) {
        errors.push(
          new AspecValidationError(`Trait inconnu "@${trait.id.toString()}" appliqué sur "${shape.id.toString()}".`, {
            code: "UNKNOWN_TRAIT",
            location: trait.source,
          }),
        );
        continue;
      }

      const metaTrait = traitShape.getTrait(MetaTrait);
      if (!metaTrait) {
        errors.push(
          new AspecValidationError(`La shape "${trait.id.toString()}" n'est pas définie avec "@trait" et ne peut pas être utilisée comme annotation.`, {
            code: "SHAPE_NOT_A_TRAIT",
            location: trait.source,
          }),
        );
        continue;
      }

      try {
        metaTrait.validateApplication(trait, traitShape, shape, session);
        if (trait.validateShape) {
          trait.validateShape(shape, session);
        }
      } catch (err) {
        if (err instanceof AspecErrors) {
          for (const sub of err.errors) {
            if (sub instanceof AspecValidationError) {
              errors.push(sub);
            }
          }
        } else if (err instanceof AspecValidationError) {
          errors.push(err);
        } else {
          errors.push(
            new AspecValidationError(err instanceof Error ? err.message : String(err), {
              code: "TRAIT_VALIDATION_FAILED",
              location: trait.source,
              cause: err,
            }),
          );
        }
      }
    }

    return errors;
  }
}
