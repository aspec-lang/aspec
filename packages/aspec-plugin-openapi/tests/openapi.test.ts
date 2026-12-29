import { AspecWorkspace } from "@aspec-lang/aspec-build";
import httpPlugin from "@aspec-lang/plugin-http";
import { describe, expect, test } from "bun:test";
import openapiPlugin from "../src";

const USERS_ASPEC = `
$edition: "2026"
namespace com.baali.users

use aspec.http#basePath
use aspec.http#http
use aspec.http#httpPath
use aspec.http#httpQuery
use aspec.http#httpError
use aspec.http#httpApiKeys

enum UserRole {
    ADMIN = "admin"
    MEMBER = "member"
}

@error(category: "notFound", code: "USER_NOT_FOUND")
@httpError(404)
structure UserNotFound {
    @required
    userId: String
}

structure User {
    @required
    id: String

    @required
    @length(min: 2, max: 100)
    name: String

    @nullable
    role: UserRole
}

@http(method: "get", path: "/users/{userId}")
@tags(["Users"])
operation GetUser {
    input := {
        @required
        @httpPath
        userId: String

        @httpQuery
        includeAudit: Boolean
    }
    output: User
    errors: [UserNotFound]
}

@basePath("/v1")
@authSchemes([{ name: "bearerAuth", type: "bearer" }])
@auth({ schemes: ["bearerAuth"] })
service UserService {
    version: "2026-01-01"
    operations: [GetUser]
}
`;

describe("@aspec-lang/plugin-openapi", () => {
  test("generates a complete OpenAPI 3.1.0 specification", async () => {
    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: {
        edition: "2026",
        sources: [],
        dependencies: [],
        plugins: {
          "aspec-openapi": {
            version: "3.1.0",
            output: "openapi-31.json",
            title: "Users Service API",
          },
        },
      },
      extraPlugins: [httpPlugin, openapiPlugin],
    });

    workspace.session.addSource(USERS_ASPEC, "users.aspec");

    const result = await workspace.build({ throwOnError: true });
    const raw = result.artifacts.get("openapi-31.json") as string;
    expect(raw).toBeDefined();

    const doc = JSON.parse(raw);
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.title).toBe("Users Service API");
    expect(doc.components.securitySchemes.bearerAuth).toEqual({ type: "http", scheme: "bearer" });

    // Route `/v1/users/{userId}`
    const getOp = doc.paths["/v1/users/{userId}"]?.get;
    expect(getOp).toBeDefined();
    expect(getOp.operationId).toBe("GetUser");
    expect(getOp.tags).toEqual(["Users"]);
    expect(getOp.parameters).toHaveLength(2);
    expect(getOp.responses["200"]).toBeDefined();
    expect(getOp.responses["404"]).toBeDefined();

    // Dialecte 3.1.0 : `nullable` utilise `anyOf` / `["...", "null"]`
    const roleProp = doc.components.schemas.User.properties.role;
    expect(roleProp.anyOf).toEqual([{ $ref: "#/components/schemas/UserRole" }, { type: "null" }]);
  });

  test("generates an OpenAPI 3.0.3 specification with the 3.0 dialect", async () => {
    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: {
        edition: "2026",
        sources: [],
        dependencies: [],
        plugins: {
          "aspec-openapi": {
            version: "3.0.3",
            output: "openapi-30.json",
          },
        },
      },
      extraPlugins: [httpPlugin, openapiPlugin],
    });

    workspace.session.addSource(USERS_ASPEC, "users.aspec");

    const result = await workspace.build({ throwOnError: true });
    const doc = JSON.parse(result.artifacts.get("openapi-30.json") as string);

    expect(doc.openapi).toBe("3.0.3");
    const roleProp = doc.components.schemas.User.properties.role;
    expect(roleProp.nullable).toBe(true);
  });
});
