import { AspecErrors, type AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import type { Shape } from "../shapes";
import { ApplyValidator } from "./apply.validator";
import { TraitValidator } from "./builtin-validators";
import { DuplicateShapeValidator } from "./duplicate-shape.validator";
import { MetadataValidator } from "./metadata.validator";
import { TraitValueValidator } from "./trait-value.validator";
import { UseValidator } from "./use.validator";
import type { ShapeValidator } from "./validator";
import { DuplicateFieldNumberValidator } from "./duplicate-field.validator";

export class ModelValidator {
  private readonly validators: ShapeValidator[] = [new TraitValidator(), new TraitValueValidator(), new DuplicateFieldNumberValidator()];

  public register(validator: ShapeValidator): this {
    this.validators.push(validator);
    return this;
  }

  public validateShape(shape: Shape, session: ModelSession): AspecValidationError[] {
    const errors: AspecValidationError[] = [...shape.validate()];
    for (const validator of this.validators) {
      errors.push(...validator.validate(shape, session));
    }
    return errors;
  }

  public validateSession(session: ModelSession): AspecValidationError[] {
    const errors: AspecValidationError[] = [
      ...session.getControlErrors(),
      ...MetadataValidator.validateSession(session),
      ...UseValidator.validateSession(session),
      ...DuplicateShapeValidator.validateSession(session),
      ...ApplyValidator.validateSession(session),
    ];
    for (const shape of session.getAllShapes().values()) {
      if (shape.id.namespace === "aspec.prelude") continue;
      errors.push(...this.validateShape(shape, session));
    }
    return errors;
  }

  public assertValid(session: ModelSession): void {
    const errors = this.validateSession(session);
    if (errors.length > 0) {
      throw new AspecErrors(errors);
    }
  }
}
