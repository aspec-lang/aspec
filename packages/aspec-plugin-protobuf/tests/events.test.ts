import { AspecWorkspace } from "@aspec-lang/aspec-build";
import rpcPlugin from "@aspec-lang/plugin-rpc";
import { expect, test } from "bun:test";
import protobufPlugin from "../src";

test("generates the payload and the envelope", async () => {
  const workspace = await AspecWorkspace.create({
    rootDir: process.cwd(),
    config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-protobuf": {} } },
    extraPlugins: [rpcPlugin, protobufPlugin],
  });
  workspace.session.addSource(
    `
    namespace shop.v1
    use aspec.rpc#rpc
    @event(name: "product.created") structure Created { @required @field(number: 1) id: String }
    @rpc service Shop { version: "1" events: [Created] }
    `,
    "shop.aspec",
  );

  const result = await workspace.build({ throwOnError: true });
  const proto = result.artifacts.get("service.proto") as string;

  expect(proto).toContain("message Created {");
  expect(proto).toContain("message CreatedCloudEvent {");
  expect(proto).toContain("Created data = 8;");
});
