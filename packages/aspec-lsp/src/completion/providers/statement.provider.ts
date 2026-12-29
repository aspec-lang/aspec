import { Prelude } from "@aspec-lang/aspec-model";
import { CompletionItemKind, type CompletionItem } from "vscode-languageserver/node";
import type { CompletionRequest } from "../item-builder";

type Keyword = readonly [label: string, snippet: string, detail: string];

const SHAPES: readonly Keyword[] = [
  ["structure", "structure ${1:Name} {\n\t$0\n}", "Declare a structure"],
  ["operation", "operation ${1:Name} {\n\tinput := {\n\t\t$0\n\t}\n}", "Declare an operation"],
  ["service", 'service ${1:Name} {\n\tversion: "${2:2026-01-01}"\n\toperations: [$0]\n}', "Declare a service"],
  ["list", "list ${1:Name} {\n\tmember: ${2:String}\n}", "Declare a list"],
  ["map", "map ${1:Name} {\n\tkey: ${2:String}\n\tvalue: ${3:String}\n}", "Declare a map"],
  ["union", "union ${1:Name} {\n\t$0\n}", "Declare a union"],
  ["enum", 'enum ${1:Name} {\n\t${2:VALUE} = "${3:value}"\n}', "Declare an enum"],
  ...["string", "integer", "long", "float", "double", "boolean", "timestamp", "blob", "document"].map(
    (kind): Keyword => [kind, `${kind} \${1:Name}`, `Shape simple ${kind}`],
  ),
];

function keywords(request: CompletionRequest, list: readonly Keyword[]): CompletionItem[] {
  return list.map(([label, text, detail]) => request.item({ label, text, detail, snippet: true, kind: CompletionItemKind.Keyword }));
}

function rootKeywords(request: CompletionRequest): CompletionItem[] {
  const { document, cursor } = request;
  if (!cursor.onNewLine || /[.#$]/.test(cursor.prefix)) return [];
  if (cursor.appliedTraits.length > 0) return keywords(request, SHAPES);

  if (document.namespace === undefined) {
    return keywords(request, [
      ["namespace", "namespace ${1:com.example}", "Declare the namespace"],
      ["metadata", 'metadata ${1:key} = "${2:value}"', "Model metadata"],
    ]);
  }

  if (cursor.offset < (document.namespaceEnd ?? 0)) {
    return keywords(request, [["metadata", 'metadata ${1:key} = "${2:value}"', "Model metadata"]]);
  }

  const beforeShapes = !cursor.after.some((t) => t.text === "use") && document.shapes.length === 0;
  const header: Keyword[] = beforeShapes || cursor.after.length > 0 ? [["use", "use ", "Import a shape"]] : [];
  return keywords(request, [...header, ...SHAPES, ["apply", "apply ${1:Target} @${2:trait}", "Apply a trait remotely"]]);
}

function applyMembers(request: CompletionRequest): CompletionItem[] {
  const [base] = request.cursor.prefix.split("$");
  const shape = request.catalog.get(request.catalog.resolve(base!));
  return [...(shape?.members.keys() ?? [])].map((name) => request.item({ label: `${base}$${name}`, kind: CompletionItemKind.Field, detail: shape!.id }));
}

export function completeStatement(request: CompletionRequest): CompletionItem[] {
  const { cursor, catalog } = request;
  const { kind, expect } = cursor.statement;

  if (expect === "name") {
    if (cursor.onNewLine) return [];
    if (kind === "control") {
      return [request.item({ label: "edition", text: 'edition: "2026"', kind: CompletionItemKind.Property, detail: "Language version" })];
    }
    if (kind === "use") {
      const imported = new Set(catalog.imports.values());
      return catalog
        .candidates((s) => s.namespace !== Prelude.namespace && s.namespace !== catalog.namespace && !imported.has(s.id))
        .map((s) => request.item({ label: s.id, kind: CompletionItemKind.Reference, detail: s.kind }));
    }
    if (kind === "apply") {
      if (cursor.prefix.includes("$")) return applyMembers(request);
      return catalog.candidates((s) => s.namespace !== Prelude.namespace).map((s) => request.shapeItem(s));
    }
    return [];
  }

  return expect === "done" || (kind === "apply" && expect === "body") ? rootKeywords(request) : [];
}
