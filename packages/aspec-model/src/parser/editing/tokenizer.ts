export type EditingTokenType = "ident" | "string" | "number" | "comment" | "punct";

export interface EditingToken {
  readonly type: EditingTokenType;
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly unterminated: boolean;
}

const RULES: readonly [EditingTokenType | "space", RegExp][] = [
  ["space", /\s+/y],
  ["comment", /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
  ["string", /"(?:[^"\\\r\n]|\\.)*"?/y],
  ["ident", /[A-Za-z_]\w*(?:\.\w*)*(?:#\w*)?(?:\$\w*)?/y],
  ["number", /-?\d+(?:\.\d*)?(?:[eE][+-]?\d*)?/y],
  ["punct", /:=|[\s\S]/y],
];

export function tokenizeForEditing(source: string): EditingToken[] {
  const tokens: EditingToken[] = [];
  let offset = 0;

  while (offset < source.length) {
    for (const [type, pattern] of RULES) {
      pattern.lastIndex = offset;
      const match = pattern.exec(source);
      if (!match) continue;

      const text = match[0];
      const end = offset + text.length;
      if (type !== "space") {
        const unterminated = (type === "string" && !/^"(?:[^"\\]|\\.)*"$/.test(text)) || (text.startsWith("/*") && !(text.length >= 4 && text.endsWith("*/")));
        tokens.push({ type, text, start: offset, end, unterminated });
      }
      offset = end;
      break;
    }
  }

  return tokens;
}

export function isInsideLiteral(tokens: readonly EditingToken[], offset: number): boolean {
  return tokens.some((t) => {
    if (offset <= t.start) return false;
    if (t.type === "comment") {
      const isLine = t.text.startsWith("//");
      return isLine || t.unterminated ? offset <= t.end : offset < t.end;
    }
    if (t.type === "string") return t.unterminated ? offset <= t.end : offset < t.end;
    if (t.type === "number") return offset <= t.end;
    return false;
  });
}
