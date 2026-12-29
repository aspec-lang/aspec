export interface CodeWriterOptions {
  readonly indentText?: string;
  readonly newline?: string;
  readonly renderImports?: (imports: ReadonlyMap<string, ReadonlySet<string>>) => string[];
}

export class CodeWriter {
  private readonly indentText: string;
  private readonly newline: string;
  private readonly renderImports?: (imports: ReadonlyMap<string, ReadonlySet<string>>) => string[];

  private readonly $lines: string[] = [];
  private readonly $imports = new Map<string, Set<string>>();
  private indentLevel = 0;

  public constructor(options: CodeWriterOptions = {}) {
    this.indentText = options.indentText ?? "  ";
    this.newline = options.newline ?? "\n";
    this.renderImports = options.renderImports;
  }

  public get lines(): readonly string[] {
    return this.$lines;
  }

  public get imports(): ReadonlyMap<string, ReadonlySet<string>> {
    return this.$imports;
  }

  public indent(): this {
    this.indentLevel++;
    return this;
  }

  public dedent(): this {
    this.indentLevel = Math.max(0, this.indentLevel - 1);
    return this;
  }

  public writeLine(line = ""): this {
    if (line.length === 0) {
      this.$lines.push("");
    } else {
      this.$lines.push(`${this.indentText.repeat(this.indentLevel)}${line}`);
    }
    return this;
  }

  public writeLines(lines: readonly string[]): this {
    for (const line of lines) {
      this.writeLine(line);
    }
    return this;
  }

  public openBlock(header: string, openBrace = "{"): this {
    this.writeLine(openBrace ? `${header} ${openBrace}` : header);
    return this.indent();
  }

  public closeBlock(closeBrace = "}"): this {
    this.dedent();
    if (closeBrace) {
      this.writeLine(closeBrace);
    }
    return this;
  }

  public addImport(from: string, symbolName: string): this {
    let set = this.$imports.get(from);
    if (!set) {
      set = new Set();
      this.$imports.set(from, set);
    }
    set.add(symbolName);
    return this;
  }

  public toString(): string {
    const headerLines = this.renderImports ? this.renderImports(this.$imports) : [];
    if (headerLines.length === 0) {
      return this.$lines.join(this.newline);
    }
    return [...headerLines, "", ...this.$lines].join(this.newline);
  }
}
