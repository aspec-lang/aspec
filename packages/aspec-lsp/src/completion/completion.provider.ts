import { analyzeDocument, type ModelSession } from "@aspec-lang/aspec-model";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { CompletionItem, Position } from "vscode-languageserver/node";
import { CompletionCatalog } from "./catalog";
import { CompletionRequest } from "./item-builder";
import { completeArray, completeOperation, completeService, completeShapeBody, completeStatement, completeTraitName, completeTraitValue } from "./providers";

function dispatch(request: CompletionRequest): CompletionItem[] {
  const { cursor } = request;
  if (cursor.expectsTraitName) return completeTraitName(request);

  const traitValue = completeTraitValue(request);
  if (traitValue) return traitValue;

  const frame = cursor.frames.at(-1);
  if (!frame) return completeStatement(request);

  switch (frame.kind) {
    case "shape":
      return completeShapeBody(request, frame);
    case "operation":
      return completeOperation(request, frame);
    case "service":
      return completeService(request, frame);
    case "array":
      return completeArray(request, frame, cursor.frames.at(-2));
    default:
      return [];
  }
}

export function provideCompletions(textDocument: TextDocument, fileId: string, position: Position, session: ModelSession): CompletionItem[] {
  const { document, cursor } = analyzeDocument(textDocument.getText(), textDocument.offsetAt(position));
  if (!cursor) return [];

  return dispatch(new CompletionRequest(textDocument, document, cursor, new CompletionCatalog(session, fileId, document)));
}
