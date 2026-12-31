import { AspecWorkspace } from "@aspec-lang/aspec-build";
import httpPlugin from "@aspec-lang/plugin-http";
import rpcPlugin from "@aspec-lang/plugin-rpc";
import { expect, test } from "bun:test";
import protobufPlugin from "../src";

test("emits @rpcOptions(protoOptions) and google.api.http", async () => {
  const workspace = await AspecWorkspace.create({
    rootDir: process.cwd(),
    config: { edition: "2026", sources: [], dependencies: [], plugins: { "aspec-protobuf": { googleApiHttp: true } } },
    extraPlugins: [httpPlugin, rpcPlugin, protobufPlugin],
  });
  workspace.session.addSource(
    `
    namespace users.v1
    use aspec.http#basePath
    use aspec.http#http
    use aspec.http#httpPath
    use aspec.rpc#rpc
    use aspec.rpc#rpcOptions

    @rpc
    @http(method: "get", path: "/users/{userId}")
    @rpcOptions("idempotency_level": "enum:NO_SIDE_EFFECTS")
    operation GetUser {
      input := { @required @httpPath @field(number: 1) userId: String }
      output := { @field(number: 1) name: String }
    }

    @rpc
    @basePath("/v1")
    service Users { version: "1" operations: [GetUser] }
    `,
    "users.aspec",
  );

  const result = await workspace.build({ throwOnError: true });
  const proto = result.artifacts.get("service.proto") as string;

  expect(proto).toContain("option idempotency_level = NO_SIDE_EFFECTS;");
  expect(proto).toContain('get: "/v1/users/{user_id}"');
});
