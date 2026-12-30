import { describe, expect, test } from "bun:test";
import { formatAspec } from "../src";

const MESSY = `
  $edition:"2026"
  namespace   com.baali.catalog
  use baali.common#Money
  use baali.common#Id
  use baali.common#Id


  // Product entity
  @entity(name:"catalog.product")
  structure   Product   {
  @required
  id:Id, // trailing
      /* price */
  price :  Money
  }
  operation Get { errors:[NotFound] }
`;

const CLEAN = `$edition: "2026"
namespace com.baali.catalog
use baali.common#Id
use baali.common#Money

// Product entity
@entity(name: "catalog.product")
structure Product {
    @required
    id: Id, // trailing
    /* price */
    price: Money
}
operation Get { errors: [NotFound] }
`;

describe("formatAspec", () => {
  test("normalizes spacing, keeps comments and identifiers, sorts imports", () => {
    expect(formatAspec(MESSY)).toBe(CLEAN);
    expect(formatAspec(CLEAN)).toBe(CLEAN);
  });

  test("leaves a file with syntax errors untouched", () => {
    expect(formatAspec("structure {")).toBe("structure {");
  });
});
