import { describe, expect, test } from "bun:test";
import { ModelSession, ModelValidator, Prelude, StructureShape } from "../src";

function load(source: string) {
  const session = new ModelSession(undefined, { minimalPrelude: false });
  session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });
  session.addSource(source, "reuse.aspec");
  const codes = new ModelValidator().validateSession(session).map((e) => e.code);
  const member = (shape: string, name: string) => (session.getShape(`app#${shape}`) as StructureShape).getMember(name)!;
  return { codes, member };
}

const SOURCE = `
  namespace app

  structure Product {
    @required
    @field(number: 5)
    @documentation("Creation date")
    createdAt: Timestamp

    @range(min: 1)
    stock: Integer
  }
`;

describe("member reuse (Structure$member)", () => {
  test("copies the type and traits, including @required and @field", () => {
    const { codes, member } = load(`${SOURCE} structure Update { at: Product$createdAt }`);
    const at = member("Update", "at");

    expect(codes).toEqual([]);
    expect(at.target.id.toString()).toBe("aspec.prelude#Timestamp");
    expect(at.hasTrait("aspec.prelude#documentation")).toBe(true);
    expect(at.hasTrait("aspec.prelude#required")).toBe(true);
    expect(at.hasTrait("aspec.prelude#field")).toBe(true);
  });

  test("local traits win, through a chain", () => {
    const { member } = load(`${SOURCE}
      structure A { at: Product$createdAt }
      structure B { @documentation("Local") at: A$at }
    `);
    expect(member("B", "at").getTrait("aspec.prelude#documentation")?.toNode().toJson()).toBe("Local");
    expect(member("B", "at").target.id.name).toBe("Timestamp");
  });

  test("trait values are validated against the reused type", () => {
    const { codes } = load(`${SOURCE}
      @trait structure tag { key: Product$stock }
      @tag(key: { key: 0 })
      structure Bad {}
    `);
    expect(codes).toContain("INVALID_TRAIT_VALUE_TYPE");
  });

  test("rejects cycles", () => {
    const { codes } = load(`namespace app
      structure A { x: B$y }
      structure B { y: A$x }
    `);
    expect(codes).toContain("INVALID_MEMBER_REFERENCE");
  });
});
