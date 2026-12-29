import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Node } from "./node";

export class NullNode extends Node {
  public readonly type = "null" as const;

  public constructor(source?: SourceLocation) {
    super(source);
  }

  public override toJson(): null {
    return null;
  }
}
