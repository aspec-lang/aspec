import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Node } from "./node";

export class StringNode extends Node {
  public readonly type = "string" as const;
  public readonly value: string;

  public constructor(value: string, source?: SourceLocation) {
    super(source);
    this.value = value;
  }

  public override toJson(): string {
    return this.value;
  }
}
