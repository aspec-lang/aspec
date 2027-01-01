import { describe, expect, test } from "bun:test";
import { ModelSession, ModelValidator, Prelude } from "../src";

const TYPES = `
  namespace app
  enum Status { DRAFT = "draft" }
  structure Line { @required sku: String  @nullable note: String }
`;

function codes(body: string): string[] {
  const session = new ModelSession(undefined, { minimalPrelude: false });
  session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });
  session.addSource(TYPES + body, "examples.aspec");
  return new ModelValidator().validateSession(session).map((e) => e.code);
}

describe("@example and @examples", () => {
  test.each([
    `@example("abc") @length(min: 2) a: String`,
    `@examples([1, 2]) @range(min: 1) a: Integer`,
    `@example(false) a: Boolean`,
    `@example("draft") a: Status`,
    `@example(["x"]) a: StringList`,
    `@example({ sku: "a", note: null }) a: Line`,
    `@example(null) @nullable a: String`,
  ])("accepts %s", (member) => {
    expect(codes(`structure S { ${member} }`)).toEqual([]);
  });

  test.each([
    [`@example("x") a: Integer`, "INVALID_TRAIT_VALUE_TYPE"],
    [`@example(null) a: String`, "INVALID_TRAIT_VALUE_TYPE"],
    [`@examples([1, "2"]) a: Integer`, "INVALID_TRAIT_VALUE_TYPE"],
    [`@example("a") @length(min: 2) a: String`, "LENGTH_TOO_SHORT"],
    [`@example(0) @range(min: 1) a: Integer`, "RANGE_UNDERFLOW"],
    [`@example("ABC") @pattern("^[a-z]+$") a: String`, "PATTERN_MISMATCH"],
    [`@example("nope") a: Status`, "INVALID_ENUM_VALUE"],
    [`@example({}) a: Line`, "MISSING_REQUIRED_TRAIT_MEMBER"],
    [`@example({ sku: "a", x: 1 }) a: Line`, "UNKNOWN_TRAIT_MEMBER"],
    [`@example("a") @examples(["b"]) a: String`, "CONFLICTING_TRAITS"],
    [`@operationExamples([{ title: "t" }]) a: String`, "INVALID_TRAIT_TARGET"],
  ])("rejects %s", (member, code) => {
    expect(codes(`structure S { ${member} }`)).toContain(code);
  });

  test("works on a named type and on operations", () => {
    expect(codes(`@example("ab") string Slug  @operationExamples([{ title: "ok" }]) operation Get {}`)).toEqual([]);
  });
});
