import type { ShapeType } from "../../shapes";

export interface TraitUse {
  readonly name: string;
  selector?: string;
}

export interface LocalMember {
  readonly name: string;
  readonly start: number;
  target?: string;
}

export interface LocalShape {
  readonly name: string;
  readonly kind: ShapeType;
  readonly traits: TraitUse[];
  readonly members: LocalMember[];
  readonly enumValues: string[];
}

export interface DocumentInfo {
  namespace?: string;
  namespaceEnd?: number;
  readonly uses: { target: string; end: number }[];
  readonly shapes: LocalShape[];
  readonly applies: { target: string; traits: TraitUse[] }[];
}

export type FrameKind = "shape" | "enum" | "operation" | "service" | "apply" | "trait" | "object" | "array";
export type Phase = "name" | "colon" | "value" | "after" | "inline";

export interface Frame {
  readonly kind: FrameKind;
  phase: Phase;
  key?: string;
  readonly keys: Set<string>;
  readonly shape?: LocalShape;
  readonly trait?: TraitUse;
  member?: LocalMember;
}

export type StatementKind = "none" | "namespace" | "use" | "apply" | "metadata" | "control" | "declaration";

export interface Statement {
  kind: StatementKind;
  expect: "name" | "colon" | "value" | "body" | "done";
  shape?: LocalShape;
  target?: string;
}

export interface CursorContext {
  readonly prefix: string;
  readonly replaceStart: number;
  readonly offset: number;
  readonly frames: readonly Frame[];
  readonly statement: Statement;
  readonly expectsTraitName: boolean;
  readonly appliedTraits: readonly string[];
  readonly previous?: { text: string; end: number };
  readonly onNewLine: boolean;
  readonly after: readonly { type: string; text: string }[];
}
