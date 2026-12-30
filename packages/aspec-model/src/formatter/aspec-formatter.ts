import { parseAspec } from "../parser";

export interface FormatAspecOptions {
  readonly indentSize?: number;
}

// Espaces, commentaires, chaînes (même multi-lignes), identifiants, nombres, ponctuation.
const TOKEN = /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|[A-Za-z_][\w.#$]*|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|:=|[\s\S]/g;

function separator(previous: string, next: string, hadSpace: boolean): string {
  if (next.startsWith("//") || next.startsWith("/*")) return " ";
  if ([",", ";", ")", "]", ":"].includes(next) || ["(", "[", "@", "$"].includes(previous)) return "";
  if (previous === "{" && next === "}") return "";
  if ([":", ",", ":=", "=", "{"].includes(previous) || [":=", "=", "{", "}"].includes(next)) return " ";
  return hadSpace ? " " : "";
}

/**
 * Ne change que les blancs (et l'ordre des `use`) : commentaires, chaînes et
 * identifiants sont recopiés tels quels. Un fichier qui ne parse pas est rendu intact.
 */
export function formatAspec(source: string, options: FormatAspecOptions = {}): string {
  try {
    parseAspec(source);
  } catch {
    return source;
  }

  const unit = " ".repeat(options.indentSize ?? 4);
  const openers: number[] = []; // ligne de sortie de chaque bracket ouvert
  let result = "";
  let previous = "";
  let gap = "";
  let line = 0;

  for (const [token] of source.matchAll(TOKEN)) {
    if (/^\s+$/.test(token)) {
      gap = token;
      continue;
    }

    const newlines = gap.split("\n").length - 1;
    const closes = token === "}" || token === "]" || token === ")";
    if (closes) openers.pop();

    if (previous && newlines > 0) {
      const count = previous === "{" || closes ? 1 : Math.min(newlines, 2);
      line += count;
      // Plusieurs brackets ouverts sur une même ligne n'indentent qu'une fois.
      result += "\n".repeat(count) + unit.repeat(new Set(openers).size);
    } else if (previous) {
      result += separator(previous, token, gap.length > 0);
    }

    if (token === "{" || token === "[" || token === "(") openers.push(line);
    result += token;
    previous = token;
    gap = "";
  }

  const sorted = result.replace(/^use \S+(?:\n+use \S+)*$/gm, (block) => [...new Set(block.split(/\n+/))].sort().join("\n"));
  return `${sorted}\n`;
}
