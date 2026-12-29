import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { describe, expect, test } from "bun:test";
import { ModelSession, ModelValidator, ObjectNode, parseAspec, ShapeId, Trait, type Node, type Shape } from "../src";

class RangeTrait extends Trait {
  public static readonly id = ShapeId.from("com.baali.catalog#range");
  public readonly id = RangeTrait.id;

  public constructor(
    public readonly min: number | undefined,
    public readonly max: number | undefined,
    source: SourceLocation,
  ) {
    super(source);
  }

  public static fromNode(node: Node, source: SourceLocation): RangeTrait {
    const obj = node.expectObjectNode();
    return new RangeTrait(obj.getMember("min")?.expectNumberNode().value, obj.getMember("max")?.expectNumberNode().value, source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (this.min !== undefined && this.max !== undefined && this.min > this.max) {
      throw new AspecValidationError(`min (${this.min}) ne peut pas être supérieur à max (${this.max}) sur "${target.id.toString()}".`, {
        code: "INVALID_RANGE",
        location: this.source,
      });
    }
  }
}

describe("ModelValidator (Validation sémantique & incrémentale)", () => {
  test("détecte les références inconnues, les faux traits et exécute Trait.validateShape()", () => {
    const session = new ModelSession();
    session.traitRegistry.register(RangeTrait);
    const validator = new ModelValidator();

    const incrementalErrors: AspecValidationError[] = [];
    session.onShapeUpdated((shape) => {
      incrementalErrors.push(...validator.validateShape(shape, session));
    });

    const source = `
      namespace com.baali.catalog

      @trait
      structure range {
        min: Integer,
        max: Integer
      }

      structure NotATrait {}

      @range(min: 50, max: 10)
      string BadRangeTitle

      @NotATrait
      structure Product {
        id: String,
        ghost: UnknownShape
      }
    `;

    session.upsertFile("invalid.aspec", parseAspec(source, "invalid.aspec"));

    const codes = incrementalErrors.map((e) => e.code);
    expect(codes).toContain("INVALID_RANGE");
    expect(codes).toContain("SHAPE_NOT_A_TRAIT");
    expect(codes).toContain("UNRESOLVED_REFERENCE");
  });
});
