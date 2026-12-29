import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Node } from "./node";

export class ArrayNode extends Node {
  public readonly type = "array" as const;
  public readonly elements: readonly Node[];

  public constructor(elements: readonly Node[] = [], source?: SourceLocation) {
    super(source);
    this.elements = Object.freeze([...elements]);
  }

  public override toJson(): unknown[] {
    return this.elements.map((el) => el.toJson());
  }
}
