import type { Frame } from "@aspec-lang/aspec-model";
import { CompletionItemKind, type CompletionItem } from "vscode-languageserver/node";
import { ERROR_ID, isDataShape, isMapKey, isOperation, isStructure, type ShapeFilter } from "../catalog";
import type { CompletionRequest } from "../item-builder";

const refs = (request: CompletionRequest, filter: ShapeFilter, exclude: ReadonlySet<string> = new Set()) =>
  request.catalog
    .candidates(filter)
    .filter((s) => !exclude.has(s.name) && !exclude.has(s.id))
    .map((s) => request.shapeItem(s));

const field = (request: CompletionRequest, label: string, text: string, detail: string, snippet = false, retrigger = true) =>
  request.item({ label, text, detail, snippet, retrigger, kind: CompletionItemKind.Field });

const startsEntry = (request: CompletionRequest) => request.cursor.onNewLine || /^[{,]$/.test(request.cursor.previous?.text ?? "");

export function completeShapeBody(request: CompletionRequest, frame: Frame): CompletionItem[] {
  const kind = frame.shape?.kind;

  if (frame.phase === "value") {
    return refs(request, kind === "map" && frame.key === "key" ? isMapKey : isDataShape);
  }
  if (frame.phase === "colon" || !startsEntry(request)) return [];

  const fixed = kind === "list" ? ["member"] : kind === "map" ? ["key", "value"] : [];
  return fixed.filter((name) => !frame.keys.has(name)).map((name) => field(request, name, `${name}: `, `membre de ${kind}`));
}

export function completeOperation(request: CompletionRequest, frame: Frame): CompletionItem[] {
  if (frame.phase === "value") {
    if (frame.key === "input" || frame.key === "output") return refs(request, isStructure);
    if (frame.key === "errors") return [field(request, "[ ]", "[$0]", "liste d'erreurs", true)];
    return [];
  }
  if (frame.phase === "inline") {
    return [field(request, "{ }", "{\n\t$0\n}", "structure inline", true, false)];
  }
  if (frame.phase === "colon" || !startsEntry(request)) return [];

  const items: CompletionItem[] = [];
  for (const name of ["input", "output"]) {
    if (frame.keys.has(name)) continue;
    items.push(field(request, name, `${name}: `, "structure existante"));
    items.push(field(request, `${name} :=`, `${name} := {\n\t$0\n}`, "structure inline", true, false));
  }
  if (!frame.keys.has("errors")) items.push(field(request, "errors", "errors: [$0]", "erreurs possibles", true));
  return items;
}

export function completeService(request: CompletionRequest, frame: Frame): CompletionItem[] {
  if (frame.phase === "value") {
    if (frame.key === "version") return [field(request, '"version"', '"${1:2026-01-01}"', "version de l'API", true, false)];
    if (frame.key === "operations") return [field(request, "[ ]", "[$0]", "operations", true)];
    if (frame.key === "events") return [field(request, "[ ]", "[$0]", "events", true)];
    return [];
  }
  if (frame.phase === "colon" || !startsEntry(request)) return [];

  const items: CompletionItem[] = [];
  if (!frame.keys.has("version")) items.push(field(request, "version", 'version: "${1:2026-01-01}"', "version de l'API", true, false));
  if (!frame.keys.has("operations")) items.push(field(request, "operations", "operations: [$0]", "exposed operations", true));
  if (!frame.keys.has("events")) items.push(field(request, "events", "events: [$0]", "published events", true));
  return items;
}

export function completeArray(request: CompletionRequest, array: Frame, parent: Frame | undefined): CompletionItem[] {
  const separated = /^[[,]$/.test(request.cursor.previous?.text ?? "") || request.cursor.replaceStart > (request.cursor.previous?.end ?? 0);
  if (!separated) return [];

  if (parent?.kind === "service" && parent.key === "operations") return refs(request, isOperation, array.keys);
  if (parent?.kind === "operation" && parent.key === "errors") {
    return request.catalog
      .candidates(isStructure)
      .filter((s) => !array.keys.has(s.name) && !array.keys.has(s.id))
      .map((s) => request.shapeItem(s, { rank: s.traits.has(ERROR_ID) ? "0" : "1" }));
  }
  if (parent?.kind === "service" && parent.key === "events") {
    return refs(request, (s) => s.traits.has("aspec.prelude#event"), array.keys);
  }
  return [];
}
