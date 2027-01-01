import type { MemberShape, Shape } from "@aspec-lang/aspec-model";

// To expose a new trait in every generator, add one line here.
const TRAITS: Readonly<Record<string, string>> = {
  "aspec.prelude#identifier": "x-identifier",
  "aspec.prelude#references": "x-references",
  "aspec.composition#referencesEntity": "x-references-entity",
  "aspec.composition#referencesBy": "x-references-by",
  "aspec.composition#lookup": "x-lookup",
  "aspec.composition#enriches": "x-enriches",
  "aspec.composition#extensible": "x-extensible",
};
const FLAGS = new Set(["x-identifier", "x-extensible"]);

export function expandAlias(member: MemberShape): string | undefined {
  const node = member.getTrait("aspec.composition#expandable")?.toNode();
  if (!node) return undefined;
  const alias = node.isObjectNode() ? node.getMember("as") : node;
  return alias?.isStringNode() ? alias.value : member.memberName.replace(/Ids?$/, "") || member.memberName;
}

export function modelMetadata(shape: Shape): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  const entity = shape.getTrait("aspec.prelude#entity")?.toNode();
  if (entity) {
    const name = entity.isObjectNode() ? entity.getMember("name") : undefined;
    result["x-entity"] = name?.isStringNode() ? name.value : shape.id.name;
  }

  for (const [id, key] of Object.entries(TRAITS)) {
    const trait = shape.getTrait(id);
    if (trait) result[key] = FLAGS.has(key) ? true : trait.toNode().toJson();
  }

  if (shape.type === "member") {
    const alias = expandAlias(shape as MemberShape);
    if (alias) result["x-expandable"] = alias;
  }
  return result;
}

export function exampleValues(shape: Shape): unknown[] {
  const one = shape.getTrait("aspec.prelude#example")?.toNode();
  if (one) return [one.toJson()];
  const many = shape.getTrait("aspec.prelude#examples")?.toNode();
  return many?.isArrayNode() ? many.elements.map((e) => e.toJson()) : [];
}

/** The same information as one-line comments, for Protobuf, GraphQL and Thrift. */
export function modelComments(shape: Shape): string[] {
  return [
    ...Object.entries(modelMetadata(shape)).map(([key, value]) => `${key}: ${JSON.stringify(value)}`),
    ...exampleValues(shape).map((value) => `example: ${JSON.stringify(value)}`),
  ];
}
