import type { CodegenConstructor } from "@aspec-lang/aspec-codegen";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { CompletionItemKind, InsertTextFormat, type CompletionItem, type Position } from "vscode-languageserver/node";

const ROOT_KEYS: readonly { label: string; snippet: string; detail: string }[] = [
  { label: "edition", snippet: 'edition: "${1:2026}"', detail: "Version du langage Aspec" },
  { label: "sources", snippet: "sources:\n  - ${1:models}", detail: "Dossiers ou fichiers .aspec à charger" },
  { label: "dependencies", snippet: 'dependencies:\n  - "${1:@aspec-lang/plugin-http}"', detail: "Paquets ou chemins de plugins" },
  { label: "plugins", snippet: "plugins:\n  ${1:aspec-openapi}:\n    $0", detail: "Générateurs actifs et leurs options" },
];

function findEnclosingPluginId(lines: readonly string[], currentLine: number): string | undefined {
  let inPluginsBlock = false;
  let currentPluginId: string | undefined;

  for (let i = 0; i <= currentLine; i++) {
    const line = lines[i] ?? "";
    if (/^\s*$/.test(line) || /^\s*#/.test(line)) continue;

    if (/^plugins\s*:/.test(line)) {
      inPluginsBlock = true;
      currentPluginId = undefined;
      continue;
    }

    if (/^[a-zA-Z0-9_-]+\s*:/.test(line)) {
      inPluginsBlock = false;
      currentPluginId = undefined;
      continue;
    }

    if (inPluginsBlock) {
      const pluginHeader = /^ {2}([a-zA-Z0-9_.-]+)\s*:/.exec(line);
      if (pluginHeader) {
        currentPluginId = pluginHeader[1];
      }
    }
  }

  return inPluginsBlock ? currentPluginId : undefined;
}

export function provideBuildConfigCompletions(
  doc: TextDocument,
  position: Position,
  codegens: ReadonlyMap<string, CodegenConstructor> = new Map(),
): CompletionItem[] {
  const fullText = doc.getText();
  const lines = fullText.split(/\r?\n/);
  const linePrefix = doc.getText({
    start: { line: position.line, character: 0 },
    end: position,
  });

  const optValMatch = /^ {4}([a-zA-Z0-9_-]+):\s*[a-zA-Z0-9_-]*$/.exec(linePrefix);
  if (optValMatch) {
    const pluginId = findEnclosingPluginId(lines, position.line);
    const schema = pluginId ? codegens.get(pluginId)?.schema : undefined;
    const prop = schema?.[optValMatch[1]!];
    if (prop?.enum) {
      return prop.enum.map((val) => ({
        label: String(val),
        kind: CompletionItemKind.EnumMember,
        insertText: typeof val === "string" ? `"${val}"` : String(val),
      }));
    }
    if (prop?.type === "boolean") {
      return [
        { label: "true", kind: CompletionItemKind.Value },
        { label: "false", kind: CompletionItemKind.Value },
      ];
    }
    return [];
  }

  if (/^ {4}[a-zA-Z0-9_-]*$/.test(linePrefix)) {
    const pluginId = findEnclosingPluginId(lines, position.line);
    const schema = pluginId ? codegens.get(pluginId)?.schema : undefined;
    if (!schema) return [];

    return Object.entries(schema).map(([key, prop]) => {
      const defaultSnippet =
        prop.default !== undefined ? (typeof prop.default === "string" ? `"${prop.default}"` : String(prop.default)) : prop.type === "string" ? '"$1"' : "$1";

      return {
        label: key,
        kind: CompletionItemKind.Property,
        detail: `${prop.type}${prop.required ? " (requis)" : ""}${prop.description ? ` — ${prop.description}` : ""}`,
        insertText: `${key}: ${defaultSnippet}`,
        insertTextFormat: InsertTextFormat.Snippet,
      };
    });
  }

  if (/^ {2}[a-zA-Z0-9_.-]*$/.test(linePrefix)) {
    const pluginId = findEnclosingPluginId(lines, position.line);
    const beforeText = lines.slice(0, position.line + 1).join("\n");
    if (/\bplugins\s*:/.test(beforeText) && pluginId === undefined) {
      return [...codegens.keys()].map((id) => ({
        label: id,
        kind: CompletionItemKind.Module,
        detail: `Générateur Aspec (${id})`,
        insertText: `${id}:\n    $0`,
        insertTextFormat: InsertTextFormat.Snippet,
      }));
    }
  }

  if (/^[a-zA-Z]*$/.test(linePrefix)) {
    return ROOT_KEYS.filter((k) => !new RegExp(`^${k.label}\\s*:`, "m").test(fullText)).map((k) => ({
      label: k.label,
      kind: CompletionItemKind.Property,
      detail: k.detail,
      insertText: k.snippet,
      insertTextFormat: InsertTextFormat.Snippet,
    }));
  }

  return [];
}
