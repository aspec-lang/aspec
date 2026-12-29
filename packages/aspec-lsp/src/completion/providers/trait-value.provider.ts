import type { Frame } from "@aspec-lang/aspec-model";
import { CompletionItemKind, type CompletionItem } from "vscode-languageserver/node";
import type { CompletionCatalog, ShapeInfo } from "../catalog";
import type { CompletionRequest } from "../item-builder";

export function descendTraitType(catalog: CompletionCatalog, type: ShapeInfo | undefined, frame: Frame): ShapeInfo | undefined {
  if (!type) return undefined;
  if (frame.kind === "array") return type.kind === "list" ? catalog.get(type.members.get("member")) : undefined;
  if (frame.key === undefined) return frame.kind === "trait" ? type : undefined;
  if (type.kind === "structure" || type.kind === "union") return catalog.get(type.members.get(frame.key));
  if (type.kind === "map") return catalog.get(type.members.get("value"));
  return undefined;
}

function values(request: CompletionRequest, type: ShapeInfo | undefined): CompletionItem[] {
  if (!type) return [];
  const literal = (label: string, detail: string, text = label, snippet = false) =>
    request.item({ label, text, snippet, detail, kind: CompletionItemKind.Value, retrigger: snippet && text !== '"$1"' });

  switch (type.kind) {
    case "enum":
      return type.enumValues.map((value) => request.item({ label: `"${value}"`, kind: CompletionItemKind.EnumMember, detail: type.id }));
    case "string":
      return [literal('""', type.id, '"$1"', true)];
    case "boolean":
      return ["true", "false"].map((v) => literal(v, type.id));
    case "structure":
    case "union":
    case "map":
      return [literal("{ }", type.id, "{ $1 }", true)];
    case "list":
      return [literal("[ ]", type.id, "[$1]", true)];
    default:
      return [];
  }
}

function keys(request: CompletionRequest, type: ShapeInfo, frame: Frame): CompletionItem[] {
  const key = (name: string, detail: string) => request.item({ label: name, text: `${name}: `, kind: CompletionItemKind.Property, detail, retrigger: true });

  if (type.kind === "union" && frame.keys.size > 0) return [];
  if (type.kind === "structure" || type.kind === "union") {
    return [...type.members].filter(([name]) => !frame.keys.has(name)).map(([name, target]) => key(name, target));
  }
  if (type.kind === "map") {
    const keyType = request.catalog.get(type.members.get("key"));
    return (keyType?.enumValues ?? []).filter((v) => !frame.keys.has(v)).map((v) => key(v, keyType!.id));
  }
  return [];
}

export function completeTraitValue(request: CompletionRequest): CompletionItem[] | undefined {
  const { cursor, catalog } = request;
  const start = cursor.frames.findLastIndex((f) => f.kind === "trait");
  if (start === -1) return undefined;

  const frames = cursor.frames.slice(start);
  const top = frames.at(-1)!;
  let type = catalog.get(catalog.resolve(frames[0]!.trait!.name));
  for (const frame of frames.slice(0, -1)) type = descendTraitType(catalog, type, frame);
  if (!type) return [];

  const separated = !cursor.previous || /^[([{,:]$/.test(cursor.previous.text) || cursor.replaceStart > cursor.previous.end;
  if (!separated) return [];

  if (top.kind === "array") return values(request, descendTraitType(catalog, type, top));
  if (top.phase === "value") return values(request, descendTraitType(catalog, type, top));
  if (top.phase === "colon" || top.phase === "inline") return [];

  if (type.kind === "structure" || type.kind === "union" || type.kind === "map") return keys(request, type, top);
  return top.kind === "trait" && top.keys.size === 0 ? values(request, type) : [];
}
