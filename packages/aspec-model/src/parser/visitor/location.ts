import type { IToken } from "chevrotain";
import type { SourceLocation } from "@aspec-lang/aspec-utils";

export function unquoteString(raw: string): string {
  // Utilise JSON.parse pour décoder proprement les séquences d'échappement (\n, \", \uXXXX)
  return JSON.parse(raw) as string;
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
