import { modelComments } from "@aspec-lang/aspec-codegen";
import { EnumShape, ListShape, type Node, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError } from "@aspec-lang/aspec-utils";

export function fail(message: string, shape: Shape): never {
  throw new AspecValidationError(message, { code: "GRAPHQL_UNSUPPORTED", location: shape.source });
}

export const lowerFirst = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

export function description(shape: Shape, indent = ""): string {
  const node = shape.getTrait("aspec.prelude#documentation")?.toNode();
  let text = "";
  if (node?.isStringNode()) {
    const lines = node.value.replaceAll('"""', '\\"""').split(/\r?\n/);
    text = [`"""`, ...lines, `"""`].map((line) => `${indent}${line}\n`).join("");
  }
  for (const line of modelComments(shape)) text += `${indent}# ${line}\n`;
  return text;
}

export function deprecated(shape: Shape): string {
  const node = shape.getTrait("aspec.prelude#deprecated")?.toNode();
  if (!node) return "";
  const message = node.isObjectNode() ? node.getMember("message") : undefined;
  return message?.isStringNode() ? ` @deprecated(reason: ${JSON.stringify(message.value)})` : " @deprecated";
}

/** Writes a @default value as a GraphQL literal. */
export function literal(node: Node, shape: Shape | undefined): string {
  if (shape instanceof EnumShape && node.isStringNode()) {
    return [...shape.entries.values()].find((e) => e.value === node.value)?.name ?? node.value;
  }
  if (node.isArrayNode()) {
    const item = shape instanceof ListShape && shape.hasMember("member") ? shape.member.target.target : undefined;
    return `[${node.elements.map((e) => literal(e, item)).join(", ")}]`;
  }
  if (node.isObjectNode()) {
    return `{ ${[...node.members].map(([k, v]) => `${k}: ${literal(v, undefined)}`).join(", ")} }`;
  }
  return JSON.stringify(node.toJson());
}
