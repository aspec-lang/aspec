import { AspecErrors, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude, type ModelSession } from "../../model";
import type { Node } from "../../nodes";
import type { Shape } from "../../shapes";
import { validateExampleValue } from "../../validation/trait-value.validator";
import { Trait } from "../trait";

function check(values: readonly Node[], target: Shape, traitName: string, session: ModelSession): void {
  const errors = values.flatMap((value) => validateExampleValue(value, target, traitName, session));
  if (errors.length === 1) throw errors[0]!;
  if (errors.length > 1) throw new AspecErrors(errors);
}

export class ExampleTrait extends Trait {
  public static readonly id = Prelude.id("example");
  public readonly id = ExampleTrait.id;

  public constructor(
    private readonly node: Node,
    source: SourceLocation,
  ) {
    super(source);
  }

  public static fromNode(node: Node, source: SourceLocation): ExampleTrait {
    return new ExampleTrait(node, source);
  }

  public override toNode(): Node {
    return this.node;
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    check([this.node], target, "example", session);
  }
}

export class ExamplesTrait extends Trait {
  public static readonly id = Prelude.id("examples");
  public readonly id = ExamplesTrait.id;

  public constructor(
    private readonly node: Node,
    source: SourceLocation,
  ) {
    super(source);
  }

  public static fromNode(node: Node, source: SourceLocation): ExamplesTrait {
    return new ExamplesTrait(node, source);
  }

  public override toNode(): Node {
    return this.node;
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (this.node.isArrayNode()) check(this.node.elements, target, "examples", session);
  }
}
