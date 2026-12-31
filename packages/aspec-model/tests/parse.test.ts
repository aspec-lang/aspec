import { AspecErrors } from "@aspec-lang/aspec-utils";
import { describe, expect, test } from "bun:test";
import { parseAspec } from "../src";

const SAMPLE_ASPEC = `
$edition: "2026";

// Global metadata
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
  test("parses a complete .aspec file and produces a clean AST", () => {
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

  test("throws AspecErrors on a syntax error", () => {
    const invalidSource = `
      namespace com.baali.broken
      structure User {
        id:
      }
    `;

    expect(() => parseAspec(invalidSource, "broken.aspec")).toThrow(AspecErrors);
  });

  test("allows contextual keywords as member names, enum entries, and object keys", () => {
    const source = `
      namespace com.baali.keywords

      structure DocumentWrapper {
        @required
        metadata: String
        service: String
        operation: String
        structure: String
        union: String
        list: String
        map: String
        enum: String
        namespace: String
        use: String
        apply: String
        string: String
        true: Boolean
      }
            enum KeywordEnum {
        string = "string"
        map = "map"
        metadata = "metadata"
      }

      apply DocumentWrapper$metadata @required
    `;
    const ast = parseAspec(source, "keywords.aspec");
    expect(ast.shapes).toHaveLength(2);
    const docStruct = ast.shapes[0] as Extract<(typeof ast.shapes)[0], { kind: "structure" }>;
    expect(docStruct.members.map((m) => m.name)).toEqual([
      "metadata",
      "service",
      "operation",
      "structure",
      "union",
      "list",
      "map",
      "enum",
      "namespace",
      "use",
      "apply",
      "string",
      "true",
    ]);
    expect(ast.applies[0]?.rawTarget).toBe("DocumentWrapper$metadata");
  });

  test("reads bare true, false and null as literals", () => {
    const ast = parseAspec(
      `
    namespace app
    @a(true)
    @b(false)
    @c(null)
    @d(value: true)
    @e("true")
    structure S {}
  `,
      "literals.aspec",
    );

    const values = ast.shapes[0]!.traits.map((t) => t.value.toJson());
    expect(values).toEqual([true, false, null, { value: true }, "true"]);
  });
});
