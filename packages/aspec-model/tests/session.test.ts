import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { describe, expect, test } from "bun:test";
import { ModelSession, ObjectNode, OperationShape, parseAspec, ShapeId, StringShape, StructureShape, Trait, type Node, type Shape } from "../src";

// 1. Exemple d'un vrai Trait typé fourni par un plugin
class RangeTrait extends Trait {
  public static readonly id = ShapeId.from("com.baali.catalog#range");
  public readonly id = RangeTrait.id;
  public readonly min?: number;
  public readonly max?: number;

  public constructor(min: number | undefined, max: number | undefined, source: SourceLocation) {
    super(source);
    this.min = min;
    this.max = max;
  }

  public static fromNode(node: Node, source: SourceLocation): RangeTrait {
    const obj = node.expectObjectNode();
    const min = obj.getMember("min")?.expectNumberNode().value;
    const max = obj.getMember("max")?.expectNumberNode().value;
    return new RangeTrait(min, max, source);
  }

  public override toNode(): Node {
    const entries: [string, Node][] = [];
    return new ObjectNode(entries, this.source);
  }

  public override validateShape(target: Shape): void {
    if (this.min !== undefined && this.max !== undefined && this.min > this.max) {
      throw new AspecValidationError(`Le trait @range sur "${target.id.toString()}" a min (${this.min}) > max (${this.max}).`, { location: this.source });
    }
  }
}

const COMMON_FILE = `
namespace com.baali.common

structure Money {
    @required
    amount: Long,
    @required
    currency: String
}
`;

const CATALOG_FILE = `
$edition: "2026";
namespace com.baali.catalog

use com.baali.common#Money

@trait
structure range {
    min: Integer,
    max: Integer
}

@range(min: 3, max: 120)
string ProductTitle

structure Product {
    @required
    id: String,
    title: ProductTitle,
    price: Money
}

operation GetProduct {
    input := {
        @required
        id: String
    },
    output: Product
}
`;

describe("ModelSession (Réactif & Multi-fichiers)", () => {
  test("résout les imports, instancie les Traits typés, crée les inline shapes et notifie incrémentalement", () => {
    const session = new ModelSession();
    session.traitRegistry.register(RangeTrait);

    const updatedHistory: string[] = [];
    session.onShapeUpdated((shape) => {
      updatedHistory.push(shape.id.toString());
    });

    // 1. Ingestion du fichier commun
    session.upsertFile("common.aspec", parseAspec(COMMON_FILE, "common.aspec"));
    expect(updatedHistory).toContain("com.baali.common#Money");

    // 2. Ingestion du fichier catalogue
    updatedHistory.length = 0; // On vide l'historique pour observer uniquement le delta
    session.upsertFile("catalog.aspec", parseAspec(CATALOG_FILE, "catalog.aspec"));

    // Seules les shapes de catalog.aspec ont été notifiées au plugin !
    expect(updatedHistory).not.toContain("com.baali.common#Money");
    expect(updatedHistory).toContain("com.baali.catalog#Product");
    expect(updatedHistory).toContain("com.baali.catalog#GetProduct");
    expect(updatedHistory).toContain("com.baali.catalog#GetProductInput");

    // 3. Vérification du RangeTrait typé sur ProductTitle
    const titleShape = session.getShape("com.baali.catalog#ProductTitle");
    expect(titleShape).toBeInstanceOf(StringShape);
    const rangeTrait = titleShape!.getTrait(RangeTrait);
    expect(rangeTrait).toBeInstanceOf(RangeTrait);
    expect(rangeTrait?.min).toBe(3);
    expect(rangeTrait?.max).toBe(120);

    // 4. Vérification de la résolution inter-namespaces (Product$price -> com.baali.common#Money)
    const product = session.getShape("com.baali.catalog#Product") as StructureShape;
    const priceMember = product.getMember("price")!;
    expect(priceMember.target.id.toString()).toBe("com.baali.common#Money");
    expect(priceMember.target.target).toBeInstanceOf(StructureShape);

    // 5. Vérification de la structure inline GetProductInput
    const getOp = session.getShape("com.baali.catalog#GetProduct") as OperationShape;
    expect(getOp.input?.id.toString()).toBe("com.baali.catalog#GetProductInput");
    expect(getOp.input?.target).toBeInstanceOf(StructureShape);
    expect((getOp.input?.target as StructureShape).isInline).toBe(true);
  });
});
