import type { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import type { Shape } from "../shapes";

export interface ShapeValidator {
  readonly name: string;
  validate(shape: Shape, session: ModelSession): readonly AspecValidationError[];
}
