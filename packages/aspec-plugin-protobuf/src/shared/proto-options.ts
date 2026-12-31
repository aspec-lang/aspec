import type { Trait } from "@aspec-lang/aspec-model";

function literal(value: unknown): string {
  if (typeof value === "string") return value.startsWith("enum:") ? value.slice(5) : JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(literal).join(", ")}]`;
  if (value !== null && typeof value === "object") {
    return `{ ${Object.entries(value)
      .map(([k, v]) => `${k}: ${literal(v)}`)
      .join(", ")} }`;
  }
  return String(value);
}

/** Turns @rpcOptions into `name = value` strings. */
export function protoOptions(traits: Iterable<Trait>): string[] {
  for (const trait of traits) {
    if (trait.id.toString() !== "aspec.rpc#rpcOptions") continue;
    const node = trait.toNode();
    if (node.isObjectNode()) return [...node.members].map(([name, value]) => `${name} = ${literal(value.toJson())}`);
  }
  return [];
}
