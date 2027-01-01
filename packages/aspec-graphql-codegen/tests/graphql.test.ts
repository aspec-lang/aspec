import { AspecWorkspace } from "@aspec-lang/aspec-build";
import compositionPlugin from "@aspec-lang/composition-traits";
import { describe, expect, test } from "bun:test";
import graphqlPlugin from "../src";

const MODEL = `
namespace shop

use aspec.composition#enriches
use aspec.composition#extensible
use aspec.composition#lookup

@entity(name: "catalog.product")
@extensible
structure Product {
  @required @identifier id: String
  @extensible query: Document
}
list Products { member: Product }

structure Rating { rating: Double }
structure Stats { total: Integer }

@enriches("catalog.product")
structure ProductRating { @required @identifier productId: String  query: Rating }

@enriches("orders.order")
structure OrderStats { @required @identifier orderId: String  query: Stats }

@lookup("catalog.product")
operation LookupProducts {
  input := { @required ids: StringList }
  output := { @required items: Products }
}

service Shop { version: "1" operations: [LookupProducts] }
`;

async function generate(dialect: string): Promise<string> {
  const workspace = await AspecWorkspace.create({
    rootDir: process.cwd(),
    config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-graphql": { dialect } } },
    extraPlugins: [compositionPlugin, graphqlPlugin],
  });
  workspace.session.addSource(MODEL, "shop.aspec");
  const result = await workspace.build({ throwOnError: true });
  return result.artifacts.get("schema.graphql") as string;
}

describe("@aspec-lang/graphql-codegen", () => {
  test("sdl has no federation directives", async () => {
    const sdl = await generate("sdl");
    expect(sdl).toContain("type Product {");
    expect(sdl).toContain("extend type Product {");
    expect(sdl).not.toContain("@key");
    expect(sdl).toContain('# x-entity: "catalog.product"');
    expect(sdl).toContain("# x-identifier: true");
  });

  test("federation adds @key", async () => {
    expect(await generate("federation")).toContain('type Product @key(fields: "id") {');
  });

  test("grafbase adds batch lookups", async () => {
    const sdl = await generate("grafbase");
    expect(sdl).toContain("lookupProducts(ids: [ID!]!): [Product!]! @lookup");
    expect(sdl).toContain('type Order @key(fields: "id") {');
    expect(sdl).toContain("orderLookupByIds(ids: [ID!]!): [Order!]! @lookup");
  });
});
