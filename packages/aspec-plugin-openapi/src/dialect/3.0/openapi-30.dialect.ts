import type { OpenApiDialect } from "../dialect";

export class OpenApi30Dialect implements OpenApiDialect {
  public readonly version = "3.0.3" as const;

  public makeNullable(schema: Record<string, unknown>): Record<string, unknown> {
    if ("$ref" in schema) {
      return { allOf: [schema], nullable: true };
    }
    return { ...schema, nullable: true };
  }

  public applyExclusiveRange(target: Record<string, unknown>, exclusiveMin?: number, exclusiveMax?: number): void {
    if (exclusiveMin !== undefined) {
      target.minimum = exclusiveMin;
      target.exclusiveMinimum = true;
    }
    if (exclusiveMax !== undefined) {
      target.maximum = exclusiveMax;
      target.exclusiveMaximum = true;
    }
  }

  public blobSchema(): Record<string, unknown> {
    return { type: "string", format: "binary" };
  }

  public supportsWebhooks(): boolean {
    return false;
  }

  public applyExamples(target: Record<string, unknown>, values: unknown[]): void {
    target.example = values[0];
  }

  public constant(value: string): Record<string, unknown> {
    return { type: "string", enum: [value] };
  }
}
