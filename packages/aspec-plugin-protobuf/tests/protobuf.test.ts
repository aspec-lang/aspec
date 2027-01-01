import { AspecWorkspace } from "@aspec-lang/aspec-build";
import rpcPlugin from "@aspec-lang/plugin-rpc";
import { describe, expect, test } from "bun:test";
import protobufPlugin from "../src";

const CATALOG_RPC_ASPEC = `
$edition: "2026"
namespace baali.catalog.v1

use aspec.rpc#rpc

enum ProductStatus {
    @field(number: 1)
    DRAFT = "draft"

    @field(number: 2)
    ACTIVE = "active"
}

@reserved(numbers:[9], names: ["legacy_sku"])
structure Product {
    @required
    @field(number: 1)
    id: String

    @required
    @field(number: 2)
    @length(max: 5000)
    title: String

    @field(number: 3)
    description: String

    @required
    @field(number: 4)
    status: ProductStatus

    @required
    @field(number: 5)
    createdAt: Timestamp
}

structure GetProductRequest {
    @required
    @field(number: 1)
    id: String
}

@rpc
operation GetProduct {
    input: GetProductRequest
    output: Product
}

@rpc
service CatalogRpcService {
    version: "2026-01-01"
    operations: [GetProduct]
}
`;

describe("@aspec-lang/aspec-plugin-protobuf", () => {
  test("generates a valid proto3 file with messages, enums, reserved fields, and Well-Known Types", async () => {
    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: {
        edition: "2026",
        sources: [],
        dependencies: [],
        plugins: {
          "aspec-protobuf": {
            output: "catalog.proto",
            goPackage: "https://github.com",
            javaMultipleFiles: true,
          },
        },
      },
      extraPlugins: [rpcPlugin, protobufPlugin],
    });

    workspace.session.addSource(CATALOG_RPC_ASPEC, "catalog-rpc.aspec");
    const result = await workspace.build({ throwOnError: true });

    const proto = result.artifacts.get("catalog.proto") as string;
    expect(proto).toBeDefined();
    expect(proto).toContain('syntax = "proto3";');
    expect(proto).toContain("package baali.catalog.v1;");
    expect(proto).toContain('import "google/protobuf/timestamp.proto";');
    expect(proto).toContain('option go_package = "https://github.com";');
    expect(proto).toContain("option java_multiple_files = true;");

    expect(proto).toContain("enum ProductStatus {");
    expect(proto).toContain("PRODUCT_STATUS_UNSPECIFIED = 0;");
    expect(proto).toContain("PRODUCT_STATUS_DRAFT = 1;");
    expect(proto).toContain("PRODUCT_STATUS_ACTIVE = 2;");

    expect(proto).toContain("message Product {");
    expect(proto).toContain("reserved 9;");
    expect(proto).toContain('reserved "legacy_sku";');
    expect(proto).toContain("string id = 1;");
    expect(proto).toContain("optional string description = 3;");
    expect(proto).toContain("google.protobuf.Timestamp created_at = 5;");

    expect(proto).toContain("service CatalogRpcService {");
    expect(proto).toContain("rpc GetProduct (GetProductRequest) returns (Product);");
  });

  test("fails loudly when a reachable structure member misses @field(number)", async () => {
    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: {
        edition: "2026",
        sources: [],
        dependencies: [],
        plugins: {
          "aspec-protobuf": { output: "broken.proto" },
        },
      },
      extraPlugins: [rpcPlugin, protobufPlugin],
    });

    workspace.session.addSource(
      `
      $edition: "2026"
      namespace baali.broken
      use aspec.rpc#rpc

      structure MissingTag {
        id: String
      }

      @rpc
      operation Ping {
        output: MissingTag
      }

      @rpc
      service BrokenService {
        version: "1.0.0"
        operations: [Ping]
      }
      `,
      "broken.aspec",
    );

    await expect(workspace.build()).rejects.toThrow(/MISSING_PROTOBUF_FIELD_NUMBER|@field/);
  });

  test("supports Protobuf Editions (edition-2024) with @closed enums and proto2", async () => {
    const editionAspec = `
      $edition: "2026"
      namespace baali.orders.v1
      use aspec.rpc#rpc

      @closed
      enum OrderState {
        @field(number: 1)
        CREATED = "created"
      }

      @reserved(names: ["legacy_code"])
      structure Order {
        @identifier
        @example("u-1") 
        @required
        @field(number: 1)
        id: String

        @field(number: 2)
        @default(1)
        retries: Integer

        @required
        @field(number: 3)
        state: OrderState
      }

      @rpc
      operation GetOrder {
        output: Order
      }

      @rpc
      service OrderRpcService {
        version: "1.0.0"
        operations: [GetOrder]
      }
    `;

    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: {
        edition: "2026",
        sources: [],
        dependencies: [],
        plugins: {
          "aspec-protobuf": {
            syntax: "edition-2024",
            output: "orders-2024.proto",
          },
        },
      },
      extraPlugins: [rpcPlugin, protobufPlugin],
    });

    workspace.session.addSource(editionAspec, "orders.aspec");
    const result = await workspace.build({ throwOnError: true });
    const proto2024 = result.artifacts.get("orders-2024.proto") as string;

    expect(proto2024).toContain('edition = "2024";');
    expect(proto2024).toContain("option features.enum_type = CLOSED;");
    expect(proto2024).toContain("int32 retries = 2 [default = 1];");
    expect(proto2024).toContain("reserved legacy_code;");
    expect(proto2024).toContain("// x-identifier: true");
    expect(proto2024).toContain('// example: "u-1"');
  });

  test("emits buf/validate/validate.proto constraints when validation is set to protovalidate", async () => {
    const validatedAspec = `
      $edition: "2026"
      namespace baali.users.v1
      use aspec.rpc#rpc

      structure CreateUserRequest {
        @required
        @length(min: 2, max: 80)
        @field(number: 1)
        name: String

        @required
        @format("email")
        @field(number: 2)
        email: String

        @range(min: 18, max: 120)
        @field(number: 3)
        age: Integer
      }

      @rpc
      operation CreateUser {
        input: CreateUserRequest
      }

      @rpc
      service UserRpcService {
        version: "1.0.0"
        operations: [CreateUser]
      }
    `;

    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: {
        edition: "2026",
        sources: [],
        dependencies: [],
        plugins: {
          "aspec-protobuf": {
            validation: "protovalidate",
            output: "users-validated.proto",
          },
        },
      },
      extraPlugins: [rpcPlugin, protobufPlugin],
    });

    workspace.session.addSource(validatedAspec, "users-val.aspec");
    const result = await workspace.build({ throwOnError: true });
    const proto = result.artifacts.get("users-validated.proto") as string;

    expect(proto).toContain('import "buf/validate/validate.proto";');
    expect(proto).toContain("(buf.validate.field).required = true");
    expect(proto).toContain("(buf.validate.field).string = { min_len: 2, max_len: 80 }");
    expect(proto).toContain("(buf.validate.field).string = { email: true }");
    expect(proto).toContain("(buf.validate.field).int32 = { gte: 18, lte: 120 }");
  });
});
