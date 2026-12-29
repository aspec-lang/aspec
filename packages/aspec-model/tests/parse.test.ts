import { describe, expect, test } from "bun:test";
import { AspecErrors } from "@aspec-lang/aspec-utils";
import { parseAspec } from "../src";

const SAMPLE_ASPEC = `
$edition: "2026";

// Métadonnées globales
metadata version = "1.0.0"

namespace com.baali.catalog

use com.baali.common#Money
use com.baali.common#NotFoundError

@trait
structure range {
    min: Integer,
    max: Integer
}

@range(min: 3, max: 120)
string ProductTitle

enum ProductStatus {
    DRAFT = "draft",
    PUBLISHED = "published"
}

structure Product {
    @required
    id: String,

    @required
    title: ProductTitle,

    price: Money,
    status: ProductStatus
}

list ProductList {
    member: Product
}

structure ListProductsOutput {
    items: ProductList
}

@readonly
@http({path: "/v1/products/"})
operation ListProducts {
    output: ListProductsOutput,
    errors: [NotFoundError]
    input := {
      id: String
    }
}

service CatalogService {
    version: "2026-12-26",
    operations: [ListProducts]
}

apply Product$price @required
`;

describe("AspecParser", () => {
  test("parse un fichier .aspec complet et produit un AST propre", () => {
    const ast = parseAspec(SAMPLE_ASPEC, "catalog.aspec");

    expect(ast.namespace).toBe("com.baali.catalog");
    expect(ast.metadata).toHaveLength(1);
    expect(ast.metadata[0]!.key).toBe("version");
    expect(ast.metadata[0]!.value.expectStringNode().value).toBe("1.0.0");

    expect(ast.uses.map((u) => u.rawTarget)).toEqual(["com.baali.common#Money", "com.baali.common#NotFoundError"]);

    expect(ast.shapes).toHaveLength(8);

    // Vérification du trait @range(min: 3, max: 120) sur ProductTitle
    const titleShape = ast.shapes[1]!;
    expect(titleShape.name).toBe("ProductTitle");
    const rangeTrait = titleShape.traits[0]!;
    expect(rangeTrait.rawId).toBe("range");
    const rangeObj = rangeTrait.value.expectObjectNode();
    expect(rangeObj.getMember("min")?.expectNumberNode().value).toBe(3);
    expect(rangeObj.getMember("max")?.expectNumberNode().value).toBe(120);

    // Vérification de apply
    expect(ast.applies).toHaveLength(1);
    expect(ast.applies[0]!.rawTarget).toBe("Product$price");
    expect(ast.applies[0]!.traits[0]!.rawId).toBe("required");
  });

  test("lève un AspecErrors en cas d'erreur de syntaxe", () => {
    const invalidSource = `
      namespace com.baali.broken
      structure User {
        id:
      }
    `;

    expect(() => parseAspec(invalidSource, "broken.aspec")).toThrow(AspecErrors);
  });
});
