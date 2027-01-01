import type { SourceLocation } from "@aspec-lang/aspec-utils";
import type { Node, ObjectNode } from "../../nodes";

export interface ParsedControl {
  readonly key: string;
  readonly value: Node;
  readonly source: SourceLocation;
}

export interface ParsedTrait {
  readonly rawId: string;
  readonly value: Node;
  readonly source: SourceLocation;
}

export interface ParsedMember {
  readonly name: string;
  readonly rawTarget: string;
  readonly traits: readonly ParsedTrait[];
  readonly source: SourceLocation;
  readonly targetSource?: SourceLocation;
}

export interface ParsedProperty {
  readonly name: string;
  readonly source: SourceLocation;
}

export interface ParsedEnumMember {
  readonly name: string;
  readonly value?: string;
  readonly traits: readonly ParsedTrait[];
  readonly source: SourceLocation;
}

export interface ParsedInlineStructure {
  readonly members: readonly ParsedMember[];
  readonly traits: readonly ParsedTrait[];
  readonly source: SourceLocation;
}

export type SimpleShapeKind = "string" | "integer" | "long" | "float" | "double" | "boolean" | "timestamp" | "blob" | "document";

export type ParsedShape =
  | {
      readonly kind: SimpleShapeKind;
      readonly name: string;
      readonly traits: readonly ParsedTrait[];
      readonly source: SourceLocation;
    }
  | {
      readonly kind: "structure" | "union" | "list" | "map";
      readonly name: string;
      readonly members: readonly ParsedMember[];
      readonly traits: readonly ParsedTrait[];
      readonly source: SourceLocation;
    }
  | {
      readonly kind: "enum";
      readonly name: string;
      readonly members: readonly ParsedEnumMember[];
      readonly traits: readonly ParsedTrait[];
      readonly source: SourceLocation;
    }
  | {
      readonly kind: "service";
      readonly name: string;
      readonly body: ObjectNode;
      readonly traits: readonly ParsedTrait[];
      readonly source: SourceLocation;
      properties: readonly ParsedProperty[];
    }
  | {
      readonly kind: "operation";
      readonly name: string;
      readonly body: ObjectNode;
      readonly inlineInput?: ParsedInlineStructure;
      readonly inlineOutput?: ParsedInlineStructure;
      readonly traits: readonly ParsedTrait[];
      readonly source: SourceLocation;
      properties: readonly ParsedProperty[];
    };

export interface ParsedApply {
  readonly rawTarget: string;
  readonly traits: readonly ParsedTrait[];
  readonly source: SourceLocation;
}

export interface ParsedMetadata {
  readonly key: string;
  readonly value: Node;
  readonly source: SourceLocation;
}

export interface ParsedUse {
  readonly rawTarget: string;
  readonly source: SourceLocation;
}

export interface ParsedModelFile {
  readonly controls: readonly ParsedControl[];
  readonly namespace: string;
  readonly metadata: readonly ParsedMetadata[];
  readonly uses: readonly ParsedUse[];
  readonly shapes: readonly ParsedShape[];
  readonly applies: readonly ParsedApply[];
  readonly source: SourceLocation;
}

export type DistributiveOmit<T, K extends keyof any> = T extends any ? Omit<T, K> : never;

export type ParsedShapeBody = DistributiveOmit<ParsedShape, "traits">;
