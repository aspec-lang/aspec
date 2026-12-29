import { SHAPE_KEYWORDS, TraitSelector, type ShapeType } from "@aspec-lang/aspec-model";
import type { CompletionItem } from "vscode-languageserver/node";
import { TRAIT_ID } from "../catalog";
import type { CompletionRequest } from "../item-builder";

interface TraitTarget {
  readonly kind: ShapeType;
  readonly container?: ShapeType;
}

function firstTokenAfterTraits(tokens: CompletionRequest["cursor"]["after"]) {
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const { text } = tokens[i]!;
    if (text === "(") depth++;
    else if (text === ")") depth--;
    else if (text === "@") i++;
    else if (depth === 0) return tokens[i];
  }
  return undefined;
}

function traitTarget({ cursor, catalog }: CompletionRequest): TraitTarget | undefined {
  const frame = cursor.frames.at(-1);
  if (frame?.kind === "shape") return { kind: "member", container: frame.shape?.kind };
  if (frame?.kind === "enum") return { kind: "member", container: "enum" };
  if (frame?.kind === "operation") return { kind: "structure" };

  if (cursor.statement.kind === "apply" && cursor.statement.target) {
    const raw = cursor.statement.target;
    const shape = catalog.get(catalog.resolve(raw));
    if (!shape) return undefined;
    return raw.includes("$") ? { kind: "member", container: shape.kind } : { kind: shape.kind };
  }

  const next = firstTokenAfterTraits(cursor.after)?.text;
  return next && SHAPE_KEYWORDS.has(next) ? { kind: next as ShapeType } : undefined;
}

export function completeTraitName(request: CompletionRequest): CompletionItem[] {
  const { catalog, cursor } = request;
  const target = traitTarget(request);
  const applied = new Set(cursor.appliedTraits.map((name) => catalog.resolve(name)));
  const hasArguments = cursor.after[0]?.text === "(";

  return catalog
    .candidates((s) => s.traits.has(TRAIT_ID))
    .filter((s) => !applied.has(s.id) && (!target || TraitSelector.matchesKind(s.selector, target.kind, target.container)))
    .map((s) => request.shapeItem(s, { suffix: s.members.size > 0 && !hasArguments ? "($0)" : undefined }));
}
