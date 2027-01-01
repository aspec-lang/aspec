import { expandAlias, modelMetadata } from "@aspec-lang/aspec-codegen";
import type { ListShape, Shape, StructureShape } from "@aspec-lang/aspec-model";

export function applyExtensions(shape: Shape, target: Record<string, unknown>): void {
  const node = shape.getTrait("aspec.http#httpExtensions")?.toNode();
  if (node?.isObjectNode()) Object.assign(target, node.toJson());
}

export function applyComposition(shape: Shape, target: Record<string, unknown>): void {
  Object.assign(target, modelMetadata(shape));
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
