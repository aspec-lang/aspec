import { AspecWorkspace } from "@aspec-lang/aspec-build";
import httpPlugin from "@aspec-lang/plugin-http";
import { describe, expect, test } from "bun:test";
import javaPlugin from "../src";

const MODEL = `
namespace shop.catalog.v1
use aspec.http#http
use aspec.http#httpPath

@length(min: 2) string Slug
enum Status { DRAFT = "draft" }
structure Product {
  @required slug: Slug
  @length(max: 80) title: String
  @default("draft") status: Status
  @sensitive secret: String
}
@error(category: "notFound", code: "PRODUCT_NOT_FOUND") structure ProductNotFound { @required id: String }
@event(name: "catalog.product.created") structure ProductCreated { @required @orderingKey id: String }

@http(method: "get", path: "/products/{id}")
operation GetProduct { input := { @required @httpPath id: String } output: Product errors: [ProductNotFound] }

service CatalogService { version: "1" operations: [GetProduct] events: [ProductCreated] }
`;

async function generate(options: Record<string, unknown>, model = MODEL) {
  const workspace = await AspecWorkspace.create({
    rootDir: process.cwd(),
    config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-java": { basePackage: "com.shop", ...options } } },
    extraPlugins: [httpPlugin, javaPlugin],
  });
  workspace.session.addSource(model, "catalog.aspec");
  const { artifacts } = await workspace.build({ throwOnError: true });
  return (path: string) => artifacts.get(`java/com/shop/${path}`) as string | undefined;
}

describe("@aspec-lang/java-codegen", () => {
  test("spring-modulith hybrid", async () => {
    const file = await generate({});
    expect(file("catalog/api/Product.java")).toContain("public record Product(");
    expect(file("catalog/api/Product.java")).toContain("@Size(max = 80) String title");
    expect(file("catalog/api/Product.java")).toContain('Status.fromValue("draft")');
    expect(file("catalog/api/Product.java")).toContain('"secret=***"');
    expect(file("catalog/api/Slug.java")).toContain("public record Slug(");
    expect(file("catalog/api/ProductNotFoundException.java")).toContain('super(404, "PRODUCT_NOT_FOUND", details);');
    expect(file("catalog/api/CatalogServiceOperations.java")).toContain("Product getProduct(GetProductInput input);");
    expect(file("catalog/web/CatalogServiceController.java")).toContain('path = "/products/{id}"');
    expect(file("catalog/events/ProductCreated.java")).toContain('@Externalized("catalog.product.created::#{#this.id()}")');
    expect(file("catalog/events/ProductCreatedCloudEvent.java")).toContain('TYPE = "catalog.product.created"');
    expect(file("messaging/EventExternalizationConfig.java")).toContain(".mapping(ProductCreated.class, ProductCreatedCloudEvent::of)");
    expect(file("catalog/package-info.java")).toContain("ApplicationModule");
  });

  test("pure java has no framework import", async () => {
    const file = await generate({ target: "java", validation: "value-objects" });
    const sources = [file("catalog/api/Product.java"), file("catalog/api/Slug.java"), file("catalog/events/ProductCreated.java")].join();
    expect(sources).not.toMatch(/springframework|jakarta|jackson/);
    expect(file("catalog/web/CatalogServiceController.java")).toBeUndefined();
  });

  test("fails loudly on a constraint it cannot express", async () => {
    const model = 'namespace a structure B { @format("phone") c: String } operation D { output: B } service E { version: "1" operations: [D] }';
    await expect(generate({}, model)).rejects.toThrow(/@format/);
  });
});
