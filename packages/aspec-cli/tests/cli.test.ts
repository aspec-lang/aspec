import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src";

describe("Aspec CLI (init, validate, build)", () => {
  test("initializes, validates and generates aspec.model.json", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "aspec-cli-test-"));

    try {
      // 1. aspec init
      const initCode = await runCli(["init", "--project", tempDir]);
      expect(initCode).toBe(0);
      expect(await Bun.file(join(tempDir, "aspec.build.yaml")).exists()).toBe(true);
      expect(await Bun.file(join(tempDir, "models/main.aspec")).exists()).toBe(true);

      // 2. aspec validate
      const validateCode = await runCli(["validate", "--project", tempDir]);
      expect(validateCode).toBe(0);

      // 3. aspec build
      const buildCode = await runCli(["build", "--project", tempDir, "--out-dir", "dist/out"]);
      expect(buildCode).toBe(0);

      const modelFile = Bun.file(join(tempDir, "dist/out/aspec.model.json"));
      expect(await modelFile.exists()).toBe(true);

      const json = await modelFile.json();
      expect(json.aspec).toBe("2026");
      expect(json.shapes["com.example.api#ExampleService"]).toBeDefined();
      expect(json.shapes["com.example.api#GetHealth"]).toBeDefined();
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
