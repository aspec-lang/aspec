import { analyzeDocument, tokenizeForEditing, type ModelSession } from "@aspec-lang/aspec-model";
import { pathToFileURL } from "node:url";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { Location, Position } from "vscode-languageserver/node";
import { CompletionCatalog } from "../completion/catalog";
import { descendTraitType } from "../completion/providers/trait-value.provider";

export function resolveTraitMemberDefinition(
  textDocument: TextDocument,
  fileId: string,
  position: Position,
  session: ModelSession,
): Location | null | undefined {
  const source = textDocument.getText();
  const offset = textDocument.offsetAt(position);
  const tokens = tokenizeForEditing(source).filter((t) => t.type !== "comment");

  const index = tokens.findIndex((t) => t.type === "ident" && t.start <= offset && offset <= t.end);
  const word = tokens[index];
  if (!word || tokens[index + 1]?.text !== ":") return undefined;

  const { document, cursor } = analyzeDocument(source, word.end);
  if (!cursor || cursor.expectsTraitName) return undefined;

  const start = cursor.frames.findLastIndex((f) => f.kind === "trait");
  if (start === -1) return undefined;
  const frames = cursor.frames.slice(start);
  const top = frames.at(-1)!;
  if (top.kind === "array" || top.phase === "value") return undefined;

  const catalog = new CompletionCatalog(session, fileId, document);
  let type = catalog.get(catalog.resolve(frames[0]!.trait!.name));
  for (const frame of frames.slice(0, -1)) {
    type = descendTraitType(catalog, type, frame);
  }
  if (!type?.members.has(word.text)) return null;

  const range = (from: Position) => ({
    start: from,
    end: { line: from.line, character: from.character + word.text.length },
  });

  if (type.namespace === catalog.namespace) {
    const local = document.shapes.find((s) => s.name === type.name)?.members.find((m) => m.name === word.text);
    if (local) {
      return { uri: textDocument.uri, range: range(textDocument.positionAt(local.start)) };
    }
  }

  const member = session.getShape(`${type.id}$${word.text}`);
  if (!member?.source.file || member.source.line <= 0) return null;

  let uri = member.source.file.includes("://") ? member.source.file : pathToFileURL(member.source.file).href;
  if (session.isReadonlyFile(member.source.file) && uri.startsWith("file://")) {
    uri = uri.replace(/^file:\/\//, "aspec-readonly://");
  }

  return {
    uri,
    range: range({ line: member.source.line - 1, character: member.source.column - 1 }),
  };
}
