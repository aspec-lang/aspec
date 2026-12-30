import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const CLI_BIN = resolve(REPO_ROOT, "packages/aspec-cli/dist/main.js");

const PLUGIN_PACKAGES: Record<string, string> = {
  "@aspec-lang/aspec-utils": resolve(REPO_ROOT, "packages/aspec-utils"),
  "@aspec-lang/aspec-model": resolve(REPO_ROOT, "packages/aspec-model"),
  "@aspec-lang/aspec-codegen": resolve(REPO_ROOT, "packages/aspec-codegen"),
  "@aspec-lang/aspec-build": resolve(REPO_ROOT, "packages/aspec-build"),
  "@aspec-lang/plugin-http": resolve(REPO_ROOT, "packages/aspec-plugin-http"),
  "@aspec-lang/plugin-openapi": resolve(REPO_ROOT, "packages/aspec-plugin-openapi"),
  "@aspec-lang/plugin-rpc": resolve(REPO_ROOT, "packages/aspec-plugin-rpc"),
  "@aspec-lang/aspec-plugin-protobuf": resolve(REPO_ROOT, "packages/aspec-plugin-protobuf"),
  "@aspec-lang/composition-traits": resolve(REPO_ROOT, "packages/aspec-composition-traits"),
};

describe("E2E compiled CLI against external project with all plugins", () => {
  test("loads all compiled dist plugins via dependencies, formats, validates and builds OpenAPI + Protobuf", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "aspec-e2e-full-"));

    try {
      await mkdir(join(tempDir, "node_modules/@aspec-lang"), { recursive: true });
      await mkdir(join(tempDir, "models"), { recursive: true });

      for (const [pkgName, pkgPath] of Object.entries(PLUGIN_PACKAGES)) {
        const shortName = pkgName.split("/")[1]!;
        await symlink(pkgPath, join(tempDir, "node_modules/@aspec-lang", shortName), "dir");
      }

      await Bun.write(
        join(tempDir, "aspec.build.yaml"),
        `edition: "2026"
sources:
  - models
dependencies:
  - "@aspec-lang/plugin-http"
  - "@aspec-lang/plugin-openapi"
  - "@aspec-lang/plugin-rpc"
  - "@aspec-lang/aspec-plugin-protobuf"
  - "@aspec-lang/composition-traits"
plugins:
  aspec-openapi:
    version: "3.1.0"
    services:
      CatalogPublicService: "openapi.public.json"
      CatalogInternalService: "openapi.internal.json"
  aspec-protobuf:
    syntax: "proto3"
    validation: "protovalidate"
    service: "CatalogRpcService"
    output: "catalog.proto"
`,
      );

      await Bun.write(
        join(tempDir, "models/catalog.aspec"),
        `$edition: "2026"
namespace baali.catalog.v1

use aspec.composition#expandable
use aspec.composition#extensible
use aspec.composition#lookup
use aspec.composition#referencesEntity
use aspec.http#basePath
use aspec.http#http
use aspec.http#httpPath
use aspec.rpc#rpc

@entity(name: "catalog.product")
@extensible
structure Product {
    @required
    @identifier
    @field(number: 1)
    id: String

    @required
    @length(min: 2, max: 120)
    @field(number: 2)
    title: String

    @required
    @referencesEntity("taxonomy.category")
    @expandable(as: "category")
    @field(number: 3)
    categoryId: String
}

structure LookupRequest {
    @required
    @field(number: 1)
    ids: StringList
}

structure LookupResponse {
    @required
    @field(number: 1)
    results: StringList
}

@http(method: "get", path: "/products/{id}")
@rpc
operation GetProduct {
    input := {
        @required
        @httpPath
        @field(number: 1)
        id: String
    }
    output: Product
}

@http(method: "post", path: "/products/lookup")
@lookup("catalog.product")
@rpc
operation LookupProducts {
    input: LookupRequest
    output: LookupResponse
}

@basePath("/api/v1/catalog")
service CatalogPublicService {
    version: "2026-01-01"
    operations: [GetProduct]
}

@basePath("/internal/v1/catalog")
service CatalogInternalService {
    version: "2026-01-01"
    operations: [LookupProducts]
}

@rpc
service CatalogRpcService {
    version: "2026-01-01"
    operations: [GetProduct, LookupProducts]
}
`,
      );

      const fmtWriteProc = Bun.spawn(["bun", CLI_BIN, "fmt"], {
        cwd: tempDir,
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(await fmtWriteProc.exited).toBe(0);

      const fmtCheckProc = Bun.spawn(["bun", CLI_BIN, "fmt", "--check"], {
        cwd: tempDir,
        stdout: "pipe",
        stderr: "pipe",
      });
      const fmtExit = await fmtCheckProc.exited;
      const fmtOut = await new Response(fmtCheckProc.stdout).text();
      expect(fmtExit, fmtOut).toBe(0);

      const buildProc = Bun.spawn(["bun", CLI_BIN, "build"], {
        cwd: tempDir,
        stdout: "pipe",
        stderr: "pipe",
      });
      const buildExit = await buildProc.exited;
      const buildErr = await new Response(buildProc.stderr).text();
      expect(buildExit, buildErr).toBe(0);

      expect(await Bun.file(join(tempDir, "build/aspec/aspec.model.json")).exists()).toBe(true);
      expect(await Bun.file(join(tempDir, "build/aspec/openapi.public.json")).exists()).toBe(true);
      expect(await Bun.file(join(tempDir, "build/aspec/openapi.internal.json")).exists()).toBe(true);
      expect(await Bun.file(join(tempDir, "build/aspec/catalog.proto")).exists()).toBe(true);

      const protoContent = await Bun.file(join(tempDir, "build/aspec/catalog.proto")).text();
      expect(protoContent).toContain("message Product {");
      expect(protoContent).toContain("message GetProductInput {");
      expect(protoContent).toContain("message LookupRequest {");
      expect(protoContent).toContain("message LookupResponse {");
      expect(protoContent).toContain("service CatalogRpcService {");
      expect(protoContent).toContain("(buf.validate.field).required = true");

      const pubOpenApi = await Bun.file(join(tempDir, "build/aspec/openapi.public.json")).json();
      expect(pubOpenApi.paths["/api/v1/catalog/products/{id}"]).toBeDefined();
      expect(pubOpenApi.components.schemas.Product).toBeDefined();

      const intOpenApi = await Bun.file(join(tempDir, "build/aspec/openapi.internal.json")).json();
      expect(intOpenApi.paths["/internal/v1/catalog/products/lookup"]).toBeDefined();
      expect(intOpenApi.components.schemas.LookupRequest).toBeDefined();
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
