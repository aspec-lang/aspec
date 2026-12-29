export class NamingConvention {
  private constructor() {}

  public static splitWords(input: string): string[] {
    return input
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .split(/[^a-zA-Z0-9]+/)
      .filter((w) => w.length > 0);
  }

  public static toPascalCase(input: string): string {
    return this.splitWords(input)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join("");
  }

  public static toCamelCase(input: string): string {
    const pascal = this.toPascalCase(input);
    return pascal.length > 0 ? pascal.charAt(0).toLowerCase() + pascal.slice(1) : "";
  }

  public static toSnakeCase(input: string): string {
    return this.splitWords(input)
      .map((w) => w.toLowerCase())
      .join("_");
  }

  public static toScreamingSnakeCase(input: string): string {
    return this.splitWords(input)
      .map((w) => w.toUpperCase())
      .join("_");
  }

  public static toKebabCase(input: string): string {
    return this.splitWords(input)
      .map((w) => w.toLowerCase())
      .join("-");
  }

  public static escapeReservedWord(name: string, reservedWords: ReadonlySet<string>, suffix = "_"): string {
    return reservedWords.has(name) ? `${name}${suffix}` : name;
  }
}
