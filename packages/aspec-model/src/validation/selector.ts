import type { ModelSession } from "../model";
import { MemberShape, type Shape, type ShapeType } from "../shapes";

const TYPE_GROUPS: Record<string, readonly ShapeType[]> = {
  simpleType: ["string", "integer", "long", "float", "double", "boolean", "timestamp", "blob", "document"],
  number: ["integer", "long", "float", "double"],
  collection: ["list"],
};

const ALL_SHAPE_TYPES = new Set<string>([...TYPE_GROUPS.simpleType!, "member", "structure", "union", "list", "map", "enum", "service", "operation"]);

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (const ch of input) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;

    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  parts.push(current.trim());
  return parts.filter((p) => p.length > 0);
}

export class TraitSelector {
  private constructor() {}

  public static matchesTypeWord(word: string, kind: ShapeType): boolean {
    const group = TYPE_GROUPS[word];
    if (group) {
      return group.includes(kind);
    }
    return ALL_SHAPE_TYPES.has(word) ? word === kind : false;
  }

  /**
   * Évalue un sélecteur à partir des seuls types (`kind` + éventuel `containerKind`).
   * Utilisable directement par l'éditeur (LSP) même sur un document partiel.
   */
  public static matchesKind(selector: string | undefined, kind: ShapeType, containerKind?: ShapeType): boolean {
    const trimmed = selector?.trim();
    if (!trimmed || trimmed === "*") {
      return true;
    }

    const isMatch = /^:is\((.*)\)$/s.exec(trimmed);
    if (isMatch) {
      return splitTopLevelCommas(isMatch[1]!).some((part) => this.matchesKind(part, kind, containerKind));
    }

    const childMatch = /^([a-zA-Z_][a-zA-Z0-9_]*)\s*>\s*member$/.exec(trimmed);
    if (childMatch) {
      if (kind !== "member") return false;
      return containerKind ? this.matchesTypeWord(childMatch[1]!, containerKind) : true;
    }

    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(trimmed)) {
      return this.matchesTypeWord(trimmed, kind);
    }

    return true;
  }

  /**
   * Évalue un sélecteur sur une `Shape` résolue dans une `ModelSession`.
   */
  public static matches(selector: string | undefined, target: Shape, session: ModelSession): boolean {
    if (target instanceof MemberShape) {
      const containerKind = session.getShape(target.container)?.type;
      if (!containerKind && selector?.includes(">")) {
        return false;
      }
      return this.matchesKind(selector, target.type, containerKind);
    }
    return this.matchesKind(selector, target.type);
  }
}

/** @deprecated Utilisez `TraitSelector.matches` */
export const matchesTraitSelector = TraitSelector.matches.bind(TraitSelector);
