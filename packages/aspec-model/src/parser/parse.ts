import { AspecErrors, AspecSyntaxError } from "@aspec-lang/aspec-utils";
import { tokenize } from "./lexer";
import { aspecParser } from "./parser";
import { AspecAstVisitor } from "./visitor";
import type { ParsedModelFile } from "./ast";

export function parseAspec(source: string, file?: string): ParsedModelFile {
  const tokens = tokenize(source, file);

  aspecParser.input = tokens;
  const cst = aspecParser.modelFile();

  if (aspecParser.errors.length > 0) {
    const errors = aspecParser.errors.map(
      (err) =>
        new AspecSyntaxError(err.message, {
          code: "PARSER_ERROR",
          location: {
            file,
            line: err.token.startLine ?? 1,
            column: err.token.startColumn ?? 1,
          },
        }),
    );
    throw new AspecErrors(errors);
  }

  const visitor = new AspecAstVisitor(file);
  return visitor.visit(cst) as ParsedModelFile;
}
