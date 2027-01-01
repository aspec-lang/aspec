import { AspecWorkspace } from "@aspec-lang/aspec-build";
import { expect, test } from "bun:test";
import openapiPlugin from "../src";

test("wraps integration events only", async () => {
  const workspace = await AspecWorkspace.create({
    rootDir: process.cwd(),
    config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-openapi": {} } },
    extraPlugins: [openapiPlugin],
  });
  workspace.session.addSource(
    `
    namespace shop
    @event(name: "product.created", version: 2) structure Created { @required id: String }
    @event(name: "product.indexed", scope: "domain") structure Indexed { @required id: String }
    service Shop { version: "1" events: [Created, Indexed] }
    `,
    "shop.aspec",
  );

  const result = await workspace.build({ throwOnError: true });
  const doc = JSON.parse(result.artifacts.get("openapi.json") as string);
  const { schemas } = doc.components;

  expect(schemas.CreatedCloudEvent.properties.type.enum).toEqual(["product.created.v2"]);
  expect(schemas.CreatedCloudEvent.properties.data).toEqual({ $ref: "#/components/schemas/Created" });
  expect(schemas.Indexed).toBeDefined();
  expect(schemas.IndexedCloudEvent).toBeUndefined();
  expect(doc["x-events"]).toHaveLength(2);
});
