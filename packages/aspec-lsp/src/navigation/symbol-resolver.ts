import type { ModelSession, Shape } from "@aspec-lang/aspec-model";
import { pathToFileURL } from "node:url";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { Location, Position } from "vscode-languageserver/node";

const SYMBOL_CHAR_REGEX = /[a-zA-Z0-9_.#$]/;

export class SymbolResolver {
  private constructor() {}

  public static extractAt(doc: TextDocument, position: Position): string | undefined {
    const lineText = doc.getText({
      start: { line: position.line, character: 0 },
      end: { line: position.line + 1, character: 0 },
    });

    let start = position.character;
    let end = position.character;

    while (start > 0 && SYMBOL_CHAR_REGEX.test(lineText[start - 1] ?? "")) {
      start--;
    }
    while (end < lineText.length && SYMBOL_CHAR_REGEX.test(lineText[end] ?? "")) {
      end++;
    }

    const symbol = lineText.slice(start, end);
    return symbol.length > 0 ? symbol : undefined;
  }

  public static resolveAt(doc: TextDocument, fileId: string, position: Position, session: ModelSession): Shape | undefined {
    const symbol = this.extractAt(doc, position);
    return symbol ? session.resolveInFile(fileId, symbol) : undefined;
  }

  public static toLspLocation(shape: Shape, isReadonly = false): Location | undefined {
    const file = shape.source.file;
    if (!file || shape.source.line <= 0) {
      return undefined;
    }

    let uri = file.includes("://") ? file : pathToFileURL(file).href;
    if (isReadonly && uri.startsWith("file://")) {
      uri = uri.replace(/^file:\/\//, "aspec-readonly://");
    }

    const line = Math.max(0, shape.source.line - 1);
    const col = Math.max(0, shape.source.column - 1);

    return {
      uri,
      range: {
        start: { line, character: col },
        end: { line, character: col + shape.id.name.length },
      },
    };
  }

  public static formatHoverMarkdown(shape: Shape): string {
    const lines: string[] = [];
    for (const trait of shape.traits.values()) {
      lines.push(`@${trait.id.name}`);
    }
    lines.push(`${shape.type} ${shape.id.toString()}`);
    return ["```aspec", ...lines, "```"].join("\n");
  }
}
