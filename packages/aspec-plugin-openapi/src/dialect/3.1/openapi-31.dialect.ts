import type { OpenApiDialect } from "../dialect";

export class OpenApi31Dialect implements OpenApiDialect {
  public readonly version = "3.1.0" as const;

  public makeNullable(schema: Record<string, unknown>): Record<string, unknown> {
    if ("$ref" in schema) {
      return { anyOf: [schema, { type: "null" }] };
    }
    if (typeof schema.type === "string") {
      return { ...schema, type: [schema.type, "null"] };
    }
    return { anyOf: [schema, { type: "null" }] };
  }

  public applyExclusiveRange(target: Record<string, unknown>, exclusiveMin?: number, exclusiveMax?: number): void {
    if (exclusiveMin !== undefined) target.exclusiveMinimum = exclusiveMin;
    if (exclusiveMax !== undefined) target.exclusiveMaximum = exclusiveMax;
  }

  public blobSchema(): Record<string, unknown> {
    return { type: "string", contentEncoding: "base64" };
  }

  public supportsWebhooks(): boolean {
    return true;
  }

  public applyExamples(target: Record<string, unknown>, values: unknown[]): void {
    target.examples = values;
  }

  public constant(value: string): Record<string, unknown> {
    return { type: "string", const: value };
  }
}
