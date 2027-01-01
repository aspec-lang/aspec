import { CLOUD_EVENT_ATTRIBUTES } from "@aspec-lang/aspec-codegen";

export function cloudEventSchema(type: string, data: Record<string, unknown>): Record<string, unknown> {
  const properties: Record<string, unknown> = Object.fromEntries(CLOUD_EVENT_ATTRIBUTES.map(([name]) => [name, { type: "string" }]));
  properties.specversion = { type: "string", enum: ["1.0"] };
  properties.type = { type: "string", enum: [type] };
  properties.source = { type: "string", format: "uri-reference" };
  properties.time = { type: "string", format: "date-time" };
  properties.data = data;

  const required = CLOUD_EVENT_ATTRIBUTES.filter(([, isRequired]) => isRequired).map(([name]) => name);
  return { type: "object", properties, required: [...required, "data"] };
}
