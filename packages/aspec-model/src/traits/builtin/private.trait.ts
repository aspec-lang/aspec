import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { Trait } from "../trait";

export class PrivateTrait extends Trait {
  public static readonly id = Prelude.id("private");
  public readonly id = PrivateTrait.id;

  public constructor(source: SourceLocation) {
    super(source);
  }

  public static fromNode(_node: Node, source: SourceLocation): PrivateTrait {
    return new PrivateTrait(source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }
}
