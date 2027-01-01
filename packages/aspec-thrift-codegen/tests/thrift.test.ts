import { AspecWorkspace } from "@aspec-lang/aspec-build";
import rpcPlugin from "@aspec-lang/plugin-rpc";
import { describe, expect, test } from "bun:test";
import thriftPlugin from "../src";

async function generate(body: string, options: Record<string, unknown> = {}): Promise<string> {
  const workspace = await AspecWorkspace.create({
    rootDir: process.cwd(),
    config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-thrift": options } },
    extraPlugins: [rpcPlugin, thriftPlugin],
  });
  workspace.session.addSource(`namespace shop.v1\nuse aspec.rpc#rpc\n${body}`, "shop.aspec");
  const result = await workspace.build({ throwOnError: true });
  return result.artifacts.get("service.thrift") as string;
}

const service = (member: string, extra = "") => `
  structure Item { ${member} }
  ${extra}
  @rpc operation Get { output: Item }
  @rpc service Shop { version: "1" operations: [Get] }
`;

describe("@aspec-lang/thrift-codegen", () => {
  test("generates enums, structs, exceptions and methods", async () => {
    const idl = await generate(`
      enum Status { @field(number: 1) DRAFT = "draft"  @field(number: 2) LIVE = "live" }
      @error(category: "notFound") structure ProductNotFound { @field(number: 1) id: String }
      structure Product {
        @required @field(number: 1) id: Uuid
        @field(number: 2) @default("draft") status: Status
        @field(number: 3) tags: StringList
        @field(number: 4) createdAt: Timestamp
      }
      @rpc operation GetProduct {
        input := { @required @field(number: 1) id: Uuid }
        output: Product
        errors: [ProductNotFound]
      }
      @rpc operation Ping {}
      @rpc service Catalog { version: "1" operations: [GetProduct, Ping] }
    `);

    for (const expected of [
      "namespace * shop.v1",
      "DRAFT = 1,",
      "exception ProductNotFound {",
      "1: required string id",
      "2: optional Status status = Status.DRAFT",
      "3: optional list<string> tags",
      "4: optional string createdAt",
      "Product GetProduct(1: GetProductInput request) throws (1: ProductNotFound productNotFound)",
      "void Ping()",
    ]) {
      expect(idl).toContain(expected);
    }
    expect(idl.indexOf("enum Status")).toBeLessThan(idl.indexOf("struct Product {"));
  });

  test.each([
    ["missing number", service("a: String"), /@field/],
    ["id too large", service("@field(number: 40000) a: String"), /32767/],
    ["reserved word", service("@field(number: 1) list: String"), /reserved/],
    ["recursion", service("@field(number: 1) next: Item"), /Recursive/],
    ["streaming", service("@field(number: 1) @streaming a: String"), /streaming/],
    ["two services", service("@field(number: 1) a: String", '@rpc service Other { version: "1" operations: [] }'), /Multiple/],
  ])("fails on %s", async (_name, body, message) => {
    await expect(generate(body)).rejects.toThrow(message);
  });

  test("generates a CloudEvents envelope", async () => {
    const idl = await generate(`
    @event(name: "product.created") structure Created { @required @field(number: 1) id: String }
    @rpc service Shop { version: "1" events: [Created] }
  `);
    expect(idl).toContain("struct CreatedCloudEvent {");
    expect(idl).toContain("8: required Created data");
  });
});
