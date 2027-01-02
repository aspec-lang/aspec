import { CLOUD_EVENT_ATTRIBUTES, cloudEventConstants } from "@aspec-lang/aspec-codegen";
import type { OpenApiDialect } from "../dialect";

export function cloudEventSchema(type: string, data: Record<string, unknown>, dialect: OpenApiDialect): Record<string, unknown> {
  const properties: Record<string, unknown> = Object.fromEntries(CLOUD_EVENT_ATTRIBUTES.map(([name]) => [name, { type: "string" }]));
  properties.specversion = { type: "string", enum: ["1.0"] };
  properties.type = { type: "string", enum: [type] };
  properties.source = { type: "string", format: "uri-reference" };
  properties.time = { type: "string", format: "date-time" };
  properties.data = data;

  const required = CLOUD_EVENT_ATTRIBUTES.filter(([, isRequired]) => isRequired).map(([name]) => name);

  for (const [name, value] of Object.entries(cloudEventConstants(type))) properties[name] = dialect.constant(value);

  return { type: "object", properties, required: [...required, "data"] };
}
