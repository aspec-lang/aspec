// Everything that differs between dialects lives here.
export type DialectName = "sdl" | "federation" | "grafbase";

export interface Dialect {
  readonly name: DialectName;
  readonly header: string;
  readonly shareable: string;
  readonly lookup: string;
  key(fields: string): string;
}

export const DIALECTS: Record<DialectName, Dialect> = {
  sdl: { name: "sdl", header: "", shareable: "", lookup: "", key: () => "" },
  federation: {
    name: "federation",
    header: 'extend schema @link(url: "https://specs.apollo.dev/federation/v2.3", import: ["@key", "@shareable"])',
    shareable: " @shareable",
    lookup: "",
    key: (fields) => ` @key(fields: "${fields}")`,
  },
  grafbase: {
    name: "grafbase",
    header: 'extend schema @link(url: "https://specs.grafbase.com/composite-schemas/v1", import: ["@key", "@lookup", "@shareable"])',
    shareable: " @shareable",
    lookup: " @lookup",
    key: (fields) => ` @key(fields: "${fields}")`,
  },
};
