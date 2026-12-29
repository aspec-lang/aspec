import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Node } from "./node";

export class NumberNode extends Node {
  public readonly type = "number" as const;
  public readonly value: number;

  public constructor(value: number, source?: SourceLocation) {
    super(source);
    this.value = value;
  }

  public override toJson(): number {
    return this.value;
  }
}
