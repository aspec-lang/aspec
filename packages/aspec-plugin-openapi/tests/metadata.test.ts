import { AspecWorkspace } from "@aspec-lang/aspec-build";
import compositionPlugin from "@aspec-lang/composition-traits";
import httpPlugin from "@aspec-lang/plugin-http";
import { describe, expect, test } from "bun:test";
import openapiPlugin from "../src";

const MODEL = `
namespace shop
use aspec.http#http
use aspec.composition#referencesEntity
use aspec.composition#referencesBy

@entity(name: "shop.order")
structure Order {
  @required @identifier @example("o-1") id: String
  @referencesEntity("catalog.product") productId: String
  kind: String
  @referencesBy("kind") targetId: String
}

@http(method: "get", path: "/order")
operation GetOrder { output: Order }

service Shop { version: "1" operations: [GetOrder] }
`;

describe("model metadata in OpenAPI", () => {
  test.each(["3.1.0", "3.0.3"])("version %s", async (version) => {
    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-openapi": { version } } },
      extraPlugins: [httpPlugin, compositionPlugin, openapiPlugin],
    });
    workspace.session.addSource(MODEL, "shop.aspec");
    const result = await workspace.build({ throwOnError: true });
    const { Order } = JSON.parse(result.artifacts.get("openapi.json") as string).components.schemas;

    expect(Order["x-entity"]).toBe("shop.order");
    expect(Order.properties.id["x-identifier"]).toBe(true);
    expect(Order.properties.productId["x-references-entity"]).toBe("catalog.product");
    expect(Order.properties.targetId["x-references-by"]).toBe("kind");
    if (version === "3.1.0") expect(Order.properties.id.examples).toEqual(["o-1"]);
    else expect(Order.properties.id.example).toBe("o-1");
  });
});
