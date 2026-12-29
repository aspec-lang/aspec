import { AspecSyntaxError } from "@aspec-lang/aspec-utils";
import { Lexer } from "chevrotain";
import { ALL_TOKENS } from "./tokens";

export * from "./tokens";

export const aspecLexer = new Lexer(ALL_TOKENS);

export function tokenize(text: string, file?: string) {
  const result = aspecLexer.tokenize(text);

  if (result.errors.length > 0) {
    const first = result.errors[0]!;
    throw new AspecSyntaxError(first.message, {
      code: "LEXER_ERROR",
      location: {
        file,
        line: first.line ?? 1,
        column: first.column ?? 1,
      },
    });
  }

  return result.tokens;
}
