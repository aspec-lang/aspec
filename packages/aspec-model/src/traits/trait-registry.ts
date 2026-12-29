import type { SourceLocation } from "@aspec-lang/aspec-utils";
import type { Node } from "../nodes";
import type { ShapeId } from "../shapes/id";
import { DynamicTrait } from "./dynamic-trait";
import type { Trait, TraitConstructor } from "./trait";
import { registerBuiltinTraits } from "./builtin";

export class TraitRegistry {
  private readonly constructors = new Map<string, TraitConstructor>();

  public constructor(includeBuiltins = true) {
    if (includeBuiltins) {
      registerBuiltinTraits(this);
    }
  }

  public register<T extends Trait>(ctor: TraitConstructor<T>): this {
    this.constructors.set(ctor.id.toString(), ctor);
    return this;
  }

  public has(id: ShapeId | string): boolean {
    const key = typeof id === "string" ? id : id.toString();
    return this.constructors.has(key);
  }

  public instantiate(id: ShapeId, node: Node, source: SourceLocation): Trait {
    const ctor = this.constructors.get(id.toString());
    if (ctor) {
      return ctor.fromNode(node, source);
    }
    return new DynamicTrait(id, node, source);
  }
}
