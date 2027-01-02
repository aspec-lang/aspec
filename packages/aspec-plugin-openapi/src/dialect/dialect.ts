export type OpenApiVersion = "3.1.0" | "3.0.3";

export interface OpenApiDialect {
  readonly version: OpenApiVersion;
  makeNullable(schema: Record<string, unknown>): Record<string, unknown>;
  applyExclusiveRange(target: Record<string, unknown>, exclusiveMin?: number, exclusiveMax?: number): void;
  blobSchema(): Record<string, unknown>;
  supportsWebhooks(): boolean;
  applyExamples(target: Record<string, unknown>, values: unknown[]): void;
  constant(value: string): Record<string, unknown>;
}
