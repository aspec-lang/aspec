import { AspecError, type AspecErrorOptions } from "./base.error.ts";

export class AspecModelError extends AspecError {
  constructor(
    message: string,
    options: Omit<AspecErrorOptions, "code"> & { code?: string } = {},
  ) {
    super(message, { ...options, code: options.code ?? "ASPEC_MODEL_ERROR" });
  }
}

export class AspecSyntaxError extends AspecError {
  constructor(
    message: string,
    options: Omit<AspecErrorOptions, "code"> & { code?: string } = {},
  ) {
    super(message, { ...options, code: options.code ?? "ASPEC_SYNTAX_ERROR" });
  }
}

export class AspecValidationError extends AspecError {
  constructor(
    message: string,
    options: Omit<AspecErrorOptions, "code"> & { code?: string } = {},
  ) {
    super(message, {
      ...options,
      code: options.code ?? "ASPEC_VALIDATION_ERROR",
    });
  }
}
