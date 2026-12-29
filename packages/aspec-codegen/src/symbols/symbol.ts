import type { Shape } from "@aspec-lang/aspec-model";

export interface CodeSymbolOptions {
  readonly name: string;
  readonly filePath: string;
  readonly namespace?: string;
  readonly isPrimitive?: boolean;
}

export interface SymbolProvider {
  toSymbol(shape: Shape): CodeSymbol;
}

export class CodeSymbol {
  private readonly $name: string;
  private readonly $filePath: string;
  private readonly $namespace?: string;
  private readonly $isPrimitive: boolean;

  public constructor(options: CodeSymbolOptions) {
    this.$name = options.name;
    this.$filePath = options.filePath;
    this.$namespace = options.namespace;
    this.$isPrimitive = options.isPrimitive ?? false;
  }

  public get name(): string {
    return this.$name;
  }

  public get filePath(): string {
    return this.$filePath;
  }

  public get namespace(): string | undefined {
    return this.$namespace;
  }

  public get isPrimitive(): boolean {
    return this.$isPrimitive;
  }
}
