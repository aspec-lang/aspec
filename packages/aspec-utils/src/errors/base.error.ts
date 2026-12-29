import type { SourceLocation } from "../sources";

export interface AspecErrorOptions {
  readonly code: string;
  readonly location?: SourceLocation;
  readonly cause?: unknown;
}

export abstract class AspecError extends Error {
  public readonly code: string;
  public readonly location?: SourceLocation;

  public constructor(message: string, options: AspecErrorOptions) {
    super(message, { cause: options.cause });
    this.name = this.constructor.name;
    this.code = options.code;
    this.location = options.location;
  }

  public override toString(): string {
    if (!this.location) {
      return `[${this.code}] ${this.message}`;
    }
    const filePrefix = this.location.file ? `${this.location.file}:` : "";
    return `[${this.code}] ${filePrefix}${this.location.line}:${this.location.column} - ${this.message}`;
  }
}

export class AspecErrors extends AggregateError {
  public constructor(errors: AspecError[]) {
    super(errors, errors.map((e) => e.toString()).join("\n"));
  }
}
