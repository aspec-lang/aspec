import { AspecError, AspecErrors, type SourceLocation } from "@aspec-lang/aspec-utils";
import { DiagnosticSeverity, type Diagnostic, type Range } from "vscode-languageserver/node";

function locationToRange(loc?: SourceLocation): Range {
  const startLine = Math.max(0, (loc?.line ?? 1) - 1);
  const startCol = Math.max(0, (loc?.column ?? 1) - 1);
  const endLine = loc?.endLine ? Math.max(0, loc.endLine - 1) : startLine;
  const endCol = loc?.endColumn ? Math.max(0, loc.endColumn - 1) : startCol + 1;

  return {
    start: { line: startLine, character: startCol },
    end: { line: endLine, character: endCol },
  };
}

export class DiagnosticMapper {
  private constructor() {}

  public static fromAspecError(err: AspecError): Diagnostic {
    return {
      severity: DiagnosticSeverity.Error,
      range: locationToRange(err.location),
      message: err.message,
      code: err.code,
      source: "aspec",
    };
  }

  public static fromUnknown(err: unknown): Diagnostic[] {
    if (err instanceof AspecErrors) {
      return Array.from(err.errors)
        .filter((e): e is AspecError => e instanceof AspecError)
        .map((e) => this.fromAspecError(e));
    }
    if (err instanceof AspecError) {
      return [this.fromAspecError(err)];
    }
    return [
      {
        severity: DiagnosticSeverity.Error,
        range: locationToRange(),
        message: err instanceof Error ? err.message : String(err),
        source: "aspec",
      },
    ];
  }
}
