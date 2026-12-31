import { Codegen, type CodegenContext, type PluginSchema } from "@aspec-lang/aspec-codegen";
import { parseAspec } from "@aspec-lang/aspec-model";
import { AspecModelError } from "@aspec-lang/aspec-utils";
import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AspecWorkspace, definePlugin, parseBuildConfig } from "../src";

const SAMPLE_YAML = `
edition: "2026"
sources:
  - models
dependencies:
  - ./plugins/echo-plugin.ts
plugins:
  echo-codegen:
    prefix: "Baali"
`;

const MODELS_ASPEC = `
$edition: "2026";
namespace com.baali.orders

structure Order {
    @required
    id: String,
    total: Long
}

operation GetOrder {
    output: Order
}

service OrderService {
    version: "2026-01-01"
    operations: [GetOrder]
}
`;

const ECHO_PLUGIN_CODE = `
import { Codegen, ServiceClosure } from "@aspec-lang/aspec-codegen";
import { definePlugin } from "@aspec-lang/aspec-build";

class EchoCodegen extends Codegen {
  static id = "echo-codegen";
  static schema = {
    prefix: { type: "string", default: "Default" },
  };

  generate(ctx) {
    const prefix = String(ctx.options.prefix ?? "Default");
    for (const service of ctx.services) {
      const closure = ServiceClosure.fromService(service, ctx.session);
      for (const s of closure.structures) {
        ctx.emitArtifact(\`\${s.id.name}.txt\`, \`\${prefix}:\${s.id.toString()}\`);
      }
    }
  }
}

export default definePlugin({
  id: "echo-plugin",
  codegens: [EchoCodegen],
});
`;

describe("AspecWorkspace & Build Core", () => {
  test("parses aspec.build.yaml with sources, dependencies and plugins", () => {
    const cfg = parseBuildConfig(SAMPLE_YAML, "aspec.build.yaml");

    expect(cfg.edition).toBe("2026");
    expect(cfg.sources).toEqual(["models"]);
    expect(cfg.dependencies).toEqual(["./plugins/echo-plugin.ts"]);
    expect(cfg.plugins["echo-codegen"]?.prefix).toBe("Baali");
  });

  test("loads the locked prelude, runs the Codegen and produces the artifacts", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "aspec-build-test-"));

    try {
      await mkdir(join(tempDir, "models"), { recursive: true });
      await mkdir(join(tempDir, "plugins"), { recursive: true });

      await Bun.write(join(tempDir, "aspec.build.yaml"), SAMPLE_YAML);
      await Bun.write(join(tempDir, "models/orders.aspec"), MODELS_ASPEC);
      await Bun.write(join(tempDir, "plugins/echo-plugin.ts"), ECHO_PLUGIN_CODE);

      class ExtraCodegen extends Codegen<{ tag: string }> {
        public static override readonly id = "extra-codegen";
        public static override readonly schema: PluginSchema = {
          tag: { type: "string", default: "EXTRA" },
        };

        public override generate(ctx: CodegenContext<{ tag: string }>): void {
          ctx.emitArtifact("extra.txt", `${ctx.options.tag}:${ctx.services.length}`);
        }
      }

      const workspace = await AspecWorkspace.create({
        rootDir: tempDir,
        config: {
          edition: "2026",
          sources: ["models"],
          dependencies: ["./plugins/echo-plugin.ts"],
          plugins: {
            "echo-codegen": { prefix: "Baali" },
            "extra-codegen": {},
          },
        },
        extraPlugins: [definePlugin({ id: "extra", codegens: [ExtraCodegen] })],
      });

      expect(() => workspace.session.upsertFile("aspec-readonly://aspec/prelude.aspec", parseAspec("namespace x", "x"))).toThrow(AspecModelError);

      const result = await workspace.build({ throwOnError: true });

      expect(result.errors).toHaveLength(0);
      expect(result.artifacts.get("Order.txt")).toBe("Baali:com.baali.orders#Order");
      expect(result.artifacts.get("extra.txt")).toBe("EXTRA:1");
      expect(result.artifacts.has("aspec.model.json")).toBe(true);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  test("drops shapes of deleted source files between builds", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "aspec-build-test-"));

    try {
      const file = join(tempDir, "models/a.aspec");
      await Bun.write(file, "namespace app\nstructure A {}\n");
      const workspace = await AspecWorkspace.create({
        rootDir: tempDir,
        config: { edition: "2026", sources: ["models"], dependencies: [], plugins: {} },
      });

      await workspace.build({ throwOnError: true });
      await rm(file);
      await workspace.build({ throwOnError: true });

      expect(workspace.session.getShape("app#A")).toBeUndefined();
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
