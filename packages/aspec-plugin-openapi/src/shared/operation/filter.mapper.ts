import { RequiredTrait } from "@aspec-lang/aspec-model";
import type { HttpNamedParameter, HttpOperationBinding } from "@aspec-lang/plugin-http";
import type { OpenApiSchemaMapper } from "../schema";

export function mapFilterGroups(binding: HttpOperationBinding, mapper: OpenApiSchemaMapper) {
  if (binding.filterParams.length === 0) return undefined;

  const group = (params: readonly HttpNamedParameter[]) => {
    const required = params.filter((p) => p.member.hasTrait(RequiredTrait)).map((p) => p.wireName);
    return {
      type: "object",
      properties: Object.fromEntries(params.map((p) => [p.wireName, mapper.mapMember(p.member)])),
      additionalProperties: false,
      ...(required.length ? { required } : {}),
    };
  };

  return { filter: group(binding.filterParams), meta: group(binding.pageParams) };
}
