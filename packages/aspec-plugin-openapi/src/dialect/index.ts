import { OpenApi30Dialect } from "./3.0";
import { OpenApi31Dialect } from "./3.1";
import type { OpenApiDialect, OpenApiVersion } from "./dialect";

export * from "./dialect";
export * from "./3.1";
export * from "./3.0";

export function resolveOpenApiDialect(version: OpenApiVersion): OpenApiDialect {
  return version === "3.0.3" ? new OpenApi30Dialect() : new OpenApi31Dialect();
}
