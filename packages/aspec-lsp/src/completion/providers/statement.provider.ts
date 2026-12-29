import { Prelude } from "@aspec-lang/aspec-model";
import { CompletionItemKind, type CompletionItem } from "vscode-languageserver/node";
import type { CompletionRequest } from "../item-builder";

type Keyword = readonly [label: string, snippet: string, detail: string];

const SHAPES: readonly Keyword[] = [
  ["structure", "structure ${1:Name} {\n\t$0\n}", "Déclarer une structure"],
  ["operation", "operation ${1:Name} {\n\tinput := {\n\t\t$0\n\t}\n}", "Déclarer une opération"],
  ["service", 'service ${1:Name} {\n\tversion: "${2:2026-01-01}"\n\toperations: [$0]\n}', "Déclarer un service"],
  ["list", "list ${1:Name} {\n\tmember: ${2:String}\n}", "Déclarer une liste"],
  ["map", "map ${1:Name} {\n\tkey: ${2:String}\n\tvalue: ${3:String}\n}", "Déclarer une map"],
  ["union", "union ${1:Name} {\n\t$0\n}", "Déclarer une union"],
  ["enum", 'enum ${1:Name} {\n\t${2:VALUE} = "${3:value}"\n}', "Déclarer une énumération"],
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
      ["namespace", "namespace ${1:com.example}", "Déclarer le namespace"],
      ["metadata", 'metadata ${1:key} = "${2:value}"', "Métadonnée du modèle"],
    ]);
  }

  if (cursor.offset < (document.namespaceEnd ?? 0)) {
    return keywords(request, [["metadata", 'metadata ${1:key} = "${2:value}"', "Métadonnée du modèle"]]);
  }

  const beforeShapes = !cursor.after.some((t) => t.text === "use") && document.shapes.length === 0;
  const header: Keyword[] = beforeShapes || cursor.after.length > 0 ? [["use", "use ", "Importer une shape"]] : [];
  return keywords(request, [...header, ...SHAPES, ["apply", "apply ${1:Target} @${2:trait}", "Appliquer un trait à distance"]]);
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
      return [request.item({ label: "edition", text: 'edition: "2026"', kind: CompletionItemKind.Property, detail: "Version du langage" })];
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
