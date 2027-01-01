import { NamingConvention } from "@aspec-lang/aspec-codegen";
import { StructureShape, type ModelSession } from "@aspec-lang/aspec-model";
import type { Dialect } from "./dialect";
import { fail, lowerFirst } from "./format";
import type { TypeMapper } from "./type.mapper";

function entityName(shape: StructureShape): string | undefined {
  const node = shape.getTrait("aspec.prelude#entity")?.toNode();
  if (!node) return undefined;
  const name = node.isObjectNode() ? node.getMember("name") : undefined;
  return name?.isStringNode() ? name.value : shape.id.name;
}

/** Turns @enriches structures into extra fields on the entity type. */
export function buildEnrichments(session: ModelSession, namespaces: ReadonlySet<string>, types: TypeMapper, dialect: Dialect, queries: string[]): string[] {
  const structures = [...session.getAllShapes().values()].filter((s): s is StructureShape => s instanceof StructureShape);
  const extensions = new Map<string, { owner?: StructureShape; fields: Map<string, string> }>();

  for (const shape of structures) {
    const target = shape.getTrait("aspec.composition#enriches")?.toNode();
    if (!namespaces.has(shape.id.namespace) || !target?.isStringNode()) continue;

    const owner = structures.find((s) => entityName(s) === target.value);
    const typeName = owner?.id.name ?? NamingConvention.toPascalCase(target.value.split(".").pop()!);
    const extension = extensions.get(typeName) ?? { owner, fields: new Map<string, string>() };
    extensions.set(typeName, extension);

    for (const slot of shape.members.values()) {
      const contributed = slot.target.target;
      if (slot.hasTrait("aspec.prelude#identifier") || !(contributed instanceof StructureShape)) continue;

      for (const member of contributed.members.values()) {
        if (extension.fields.has(member.memberName) || owner?.hasMember(member.memberName)) {
          fail(`Field "${member.memberName}" is defined twice on "${typeName}".`, member);
        }
        extension.fields.set(member.memberName, `  ${types.field(member, "output")}`);
      }
    }
  }

  return [...extensions].map(([typeName, { owner, fields }]) => {
    const body = [...fields.values()].join("\n");
    const isLocal = owner !== undefined && types.owns(typeName, owner);
    if (isLocal || dialect.name === "sdl") return `extend type ${typeName} {\n${body}\n}`;

    // The entity belongs to another service: declare its key, then our fields.
    const keys = owner ? [...owner.members.values()].filter((m) => m.hasTrait("aspec.prelude#identifier")).map((m) => m.memberName) : ["id"];
    const [key, second] = keys;
    if (!key || second) fail(`"${typeName}" needs exactly one @identifier to be extended from another service.`, owner!);

    if (dialect.lookup) queries.push(`  ${lowerFirst(typeName)}LookupByIds(ids: [ID!]!): [${typeName}!]!${dialect.lookup}`);
    return `type ${typeName}${dialect.key(key)} {\n  ${key}: ID!\n${body}\n}`;
  });
}
