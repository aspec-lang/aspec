import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Node } from "./node";

export class BooleanNode extends Node {
  public readonly type = "boolean" as const;
  public readonly value: boolean;

  public constructor(value: boolean, source?: SourceLocation) {
    super(source);
    this.value = value;
  }

  public override toJson(): boolean {
    return this.value;
  }
}
