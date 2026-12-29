import type { SourceLocation } from "@aspec-lang/aspec-utils";
import type { Node } from "../nodes";
import type { ShapeId } from "../shapes/id";
import { Trait } from "./trait";

export class DynamicTrait extends Trait {
  public readonly id: ShapeId;
  private readonly value: Node;

  public constructor(id: ShapeId, value: Node, source?: SourceLocation) {
    super(source ?? value.source);
    this.id = id;
    this.value = value;
  }

  public override toNode(): Node {
    return this.value;
  }
}
