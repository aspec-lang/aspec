import type { ShapeType } from "../../shapes";
import { isInsideLiteral, tokenizeForEditing, type EditingToken } from "./tokenizer";
import type { CursorContext, DocumentInfo, Frame, FrameKind, LocalShape, Statement, TraitUse } from "./types";

export const SIMPLE_KINDS = ["string", "integer", "long", "float", "double", "boolean", "timestamp", "blob", "document"] as const;
export const SHAPE_KEYWORDS: ReadonlySet<string> = new Set([...SIMPLE_KINDS, "structure", "union", "list", "map", "enum", "service", "operation"]);

const CLOSERS: Record<string, readonly FrameKind[]> = {
  "}": ["shape", "enum", "operation", "service", "apply", "object"],
  ")": ["trait"],
  "]": ["array"],
};

export interface DocumentAnalysis {
  readonly document: DocumentInfo;
  readonly cursor?: CursorContext;
}

class DocumentAnalyzer {
  private readonly $document: DocumentInfo = { uses: [], shapes: [], applies: [] };
  private $frames: Frame[] = [];
  private $statement: Statement = { kind: "none", expect: "done" };
  private $pendingTraits: TraitUse[] = [];
  private $awaitingTraitName = false;
  private $openableTrait?: TraitUse;

  public get document(): DocumentInfo {
    return this.$document;
  }

  public snapshot() {
    return {
      frames: this.$frames.map((f) => ({ ...f })),
      statement: { ...this.$statement },
      expectsTraitName: this.$awaitingTraitName,
      appliedTraits: this.$pendingTraits.map((t) => t.name),
    };
  }

  public consume(token: EditingToken, next: EditingToken | undefined, startsLine: boolean): void {
    if (startsLine && this.startsNewDeclaration(token, next)) {
      this.$frames = [];
      this.$statement = { kind: "none", expect: "done" };
    }

    const openable = this.$openableTrait;
    this.$openableTrait = undefined;

    if (this.$awaitingTraitName) {
      this.$awaitingTraitName = false;
      if (token.type === "ident") {
        const trait: TraitUse = { name: token.text };
        this.$pendingTraits.push(trait);
        this.$openableTrait = trait;
        if (this.$statement.kind === "apply") this.$document.applies.at(-1)?.traits.push(trait);
        return;
      }
    }

    if (token.text === "@") {
      this.$awaitingTraitName = true;
      return;
    }
    if (token.text === "(" && openable) {
      this.push("trait", { trait: openable });
      return;
    }
    if (CLOSERS[token.text]) {
      this.close(token.text);
      return;
    }

    const frame = this.$frames.at(-1);
    if (!frame) this.topLevel(token);
    else if (frame.kind === "shape") this.shapeBody(frame, token);
    else if (frame.kind === "enum") this.enumBody(frame, token);
    else if (frame.kind !== "apply") this.valueBody(frame, token);
  }

  private startsNewDeclaration(token: EditingToken, next: EditingToken | undefined): boolean {
    return (token.text === "apply" || SHAPE_KEYWORDS.has(token.text)) && next?.type === "ident";
  }

  private push(kind: FrameKind, extra: Partial<Frame> = {}): void {
    this.$frames.push({ kind, phase: "name", keys: new Set(), ...extra });
  }

  private close(closer: string): void {
    const kinds = CLOSERS[closer]!;
    const index = this.$frames.findLastIndex((f) => kinds.includes(f.kind));
    if (index === -1) return;
    this.$frames.length = index;
    if (index === 0 && this.$statement.kind !== "apply") this.$statement.expect = "done";
  }

  private topLevel(token: EditingToken): void {
    const statement = this.$statement;
    const text = token.text;

    if (text === "$" && statement.expect === "done") {
      this.$statement = { kind: "control", expect: "name" };
      return;
    }

    if (statement.expect === "name") {
      if (token.type !== "ident" && token.type !== "string") return;
      switch (statement.kind) {
        case "namespace":
          this.$document.namespace = text;
          this.$document.namespaceEnd = token.end;
          statement.expect = "done";
          break;
        case "use":
          this.$document.uses.push({ target: text, end: token.end });
          statement.expect = "done";
          break;
        case "apply":
          this.$document.applies.push({ target: text, traits: [] });
          this.$pendingTraits = [];
          statement.target = text;
          statement.expect = "body";
          break;
        case "metadata":
        case "control":
          statement.expect = "colon";
          break;
        case "declaration": {
          const shape = statement.shape!;
          const named: LocalShape = { ...shape, name: text };
          this.$document.shapes.push(named);
          statement.shape = named;
          this.$pendingTraits = [];
          statement.expect = SIMPLE_KINDS.includes(named.kind as never) ? "done" : "body";
          break;
        }
      }
      return;
    }

    if (statement.expect === "colon" && (text === ":" || text === "=")) {
      statement.expect = "value";
      return;
    }
    if (statement.expect === "value") {
      statement.expect = "done";
      if (text === "{") this.push("object");
      else if (text === "[") this.push("array");
      return;
    }
    if (statement.expect === "body" && text === "{") {
      if (statement.kind === "apply") this.push("apply");
      else {
        const shape = statement.shape!;
        const kind = shape.kind === "operation" || shape.kind === "service" || shape.kind === "enum" ? shape.kind : "shape";
        this.push(kind, { shape });
      }
      return;
    }

    if (token.type !== "ident") return;
    if (SHAPE_KEYWORDS.has(text)) {
      this.$statement = {
        kind: "declaration",
        expect: "name",
        shape: this.newShape("", text as ShapeType, [...this.$pendingTraits]),
      };
    } else if (text === "namespace" || text === "use" || text === "apply" || text === "metadata") {
      this.$statement = { kind: text, expect: "name" };
    }
  }

  private newShape(name: string, kind: ShapeType, traits: TraitUse[] = []): LocalShape {
    return { name, kind, traits, members: [], enumValues: [] };
  }

  private shapeBody(frame: Frame, token: EditingToken): void {
    if (token.text === ":") frame.phase = "value";
    else if (token.text === ",") this.reset(frame);
    else if (token.type !== "ident") return;
    else if (frame.phase === "value") {
      if (frame.member) frame.member.target = token.text;
      frame.phase = "after";
    } else {
      frame.member = { name: token.text, start: token.start };
      frame.shape?.members.push(frame.member);
      frame.key = token.text;
      frame.keys.add(token.text);
      frame.phase = "colon";
      this.$pendingTraits = [];
    }
  }

  private enumBody(frame: Frame, token: EditingToken): void {
    if (token.text === "=") frame.phase = "value";
    else if (token.text === ",") this.reset(frame);
    else if (token.type === "string" && frame.phase === "value") {
      frame.shape?.enumValues.splice(-1, 1, token.text.replace(/^"|"$/g, ""));
      frame.phase = "after";
    } else if (token.type === "ident") {
      frame.keys.add(token.text);
      frame.shape?.enumValues.push(token.text);
      frame.phase = "after";
      this.$pendingTraits = [];
    }
  }

  private valueBody(frame: Frame, token: EditingToken): void {
    const text = token.text;

    if (text === ",") this.reset(frame);
    else if (text === ":") frame.phase = "value";
    else if (text === ":=") frame.phase = "inline";
    else if (text === "{" && frame.kind === "operation" && frame.phase === "inline") {
      const suffix = frame.key === "output" ? "Output" : "Input";
      const inline = this.newShape(`${frame.shape!.name}${suffix}`, "structure", [...this.$pendingTraits]);
      this.$document.shapes.push(inline);
      this.$pendingTraits = [];
      frame.phase = "after";
      this.push("shape", { shape: inline });
    } else if (text === "{" || text === "[") {
      frame.phase = "after";
      this.push(text === "{" ? "object" : "array");
    } else if (token.type === "ident" || token.type === "string" || token.type === "number") {
      if (frame.kind === "array") {
        frame.keys.add(text);
      } else if (frame.phase === "value") {
        if (frame.kind === "trait" && frame.key === "selector" && frame.trait) {
          frame.trait.selector = text.replace(/^"|"$/g, "");
        }
        frame.phase = "after";
      } else {
        frame.key = text.replace(/^"|"$/g, "");
        frame.keys.add(frame.key);
        frame.phase = "colon";
      }
    }
  }

  private reset(frame: Frame): void {
    frame.phase = "name";
    frame.key = undefined;
  }
}

export function analyzeDocument(source: string, offset: number): DocumentAnalysis {
  const tokens = tokenizeForEditing(source);
  const literal = isInsideLiteral(tokens, offset);
  const significant = tokens.filter((t) => t.type !== "comment");

  const partial = significant.find((t) => t.type === "ident" && t.start < offset && offset <= t.end);
  const replaceStart = partial?.start ?? offset;

  const analyzer = new DocumentAnalyzer();
  let taken: ReturnType<DocumentAnalyzer["snapshot"]> | undefined;
  let previous: EditingToken | undefined;
  let after: EditingToken[] = [];

  significant.forEach((token, index) => {
    if (!taken && token.start >= replaceStart) {
      taken = analyzer.snapshot();
      after = significant.slice(token === partial ? index + 1 : index);
    }
    const before = significant[index - 1];
    const startsLine = !before || source.slice(before.end, token.start).includes("\n");
    analyzer.consume(token, significant[index + 1], startsLine);
    if (token.start < replaceStart) previous = token;
  });
  taken ??= analyzer.snapshot();

  if (literal) return { document: analyzer.document };

  const prefix = source.slice(replaceStart, offset);
  if (partial) taken.frames.at(-1)?.keys.delete(partial.text);

  return {
    document: analyzer.document,
    cursor: {
      ...taken,
      prefix,
      replaceStart,
      offset,
      previous,
      onNewLine: !previous || source.slice(previous.end, replaceStart).includes("\n"),
      after,
    },
  };
}
