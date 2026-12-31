import { AspecWorkspace } from "@aspec-lang/aspec-build";
import compositionPlugin from "@aspec-lang/composition-traits";
import httpPlugin from "@aspec-lang/plugin-http";
import { expect, test } from "bun:test";
import openapiPlugin from "../src";

test("emits extensions, composition metadata, filters and expand", async () => {
  const workspace = await AspecWorkspace.create({
    rootDir: process.cwd(),
    config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-openapi": {} } },
    extraPlugins: [httpPlugin, compositionPlugin, openapiPlugin],
  });
  workspace.session.addSource(
    `
    namespace shop
    use aspec.http#http
    use aspec.http#filterable
    use aspec.http#httpExtensions
    use aspec.composition#expandable
    use aspec.composition#referencesEntity

    @entity(name: "catalog.product")
    @httpExtensions("x-owner": "catalog")
    structure Product {
      @required @identifier id: String
      @referencesEntity("catalog.category") @expandable categoryId: String
    }
    list Products { member: Product }

    @http(method: "get", path: "/products")
    @paginated(inputToken: "cursor", outputToken: "next", pageSize: "limit", items: "items")
    operation ListProducts {
      input := { @filterable status: String  cursor: String  limit: Integer }
      output := { items: Products  next: String }
    }
    service Shop { version: "1" operations: [ListProducts] }
    `,
    "shop.aspec",
  );

  const result = await workspace.build({ throwOnError: true });
  const doc = JSON.parse(result.artifacts.get("openapi.json") as string);

  expect(doc.paths["/products"].get.parameters.map((p: { name: string }) => p.name)).toEqual(["filter", "meta", "expand"]);
  expect(doc.components.schemas.Product["x-entity"]).toBe("catalog.product");
  expect(doc.components.schemas.Product["x-owner"]).toBe("catalog");
});
