import type { IToken } from "chevrotain";
import type { SourceLocation } from "@aspec-lang/aspec-utils";

export function unquoteString(raw: string): string {
  // Échapper les vrais retours à la ligne (multi-line strings) avant JSON.parse
  const normalized = raw.replace(/\r\n/g, "\\n").replace(/\n/g, "\\n").replace(/\r/g, "\\r");
  return JSON.parse(normalized) as string;
}

export function tokenLocation(token: IToken, file?: string): SourceLocation {
  return {
    file,
    line: token.startLine ?? 1,
    column: token.startColumn ?? 1,
    endLine: token.endLine ?? token.startLine ?? 1,
    endColumn: (token.endColumn ?? token.startColumn ?? 1) + 1,
  };
}
