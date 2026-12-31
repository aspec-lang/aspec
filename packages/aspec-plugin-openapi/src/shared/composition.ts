import { Prelude, type ListShape, type MemberShape, type Shape, type StructureShape } from "@aspec-lang/aspec-model";

/** Copies @httpExtensions into an OpenAPI object. */
export function applyExtensions(shape: Shape, target: Record<string, unknown>): void {
  const node = shape.getTrait("aspec.http#httpExtensions")?.toNode();
  if (node?.isObjectNode()) Object.assign(target, node.toJson());
}

function expandAlias(member: MemberShape): string | undefined {
  const node = member.getTrait("aspec.composition#expandable")?.toNode();
  if (!node) return undefined;
  const alias = node.isObjectNode() ? node.getMember("as") : node;
  return alias?.isStringNode() ? alias.value : member.memberName.replace(/Ids?$/, "") || member.memberName;
}

/** Adds x-entity, x-lookup and x-expandable. */
export function applyComposition(shape: Shape, target: Record<string, unknown>): void {
  const entity = shape.getTrait(Prelude.id("entity"))?.toNode();
  if (entity) {
    const name = entity.isObjectNode() ? entity.getMember("name") : undefined;
    target["x-entity"] = name?.isStringNode() ? name.value : shape.id.name;
  }

  const lookup = shape.getTrait("aspec.composition#lookup")?.toNode();
  if (lookup?.isStringNode()) target["x-lookup"] = lookup.value;

  if (shape.type === "member") {
    const alias = expandAlias(shape as MemberShape);
    if (alias) target["x-expandable"] = alias;
  }
}

/** Relations a client can ask for: on the output, or one level below (list items). */
export function collectExpandAliases(shape: Shape | undefined, depth = 1): string[] {
  if (shape?.type === "list") {
    const list = shape as ListShape;
    return list.hasMember("member") ? collectExpandAliases(list.member.target.target, depth) : [];
  }
  if (shape?.type !== "structure") return [];

  const aliases = new Set<string>();
  for (const member of (shape as StructureShape).members.values()) {
    const alias = expandAlias(member);
    if (alias) aliases.add(alias);
    if (depth > 0) collectExpandAliases(member.target.target, depth - 1).forEach((a) => aliases.add(a));
  }
  return [...aliases];
}
