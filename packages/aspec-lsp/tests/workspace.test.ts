import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { TextDocument } from "vscode-languageserver-textdocument";
import type { Connection, Diagnostic } from "vscode-languageserver/node";
import { WorkspaceController } from "../src/workspace";

test("loads a file opened during startup", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aspec-lsp-"));
  try {
    const a = join(dir, "a.aspec");
    const b = join(dir, "b.aspec");
    await Bun.write(a, "namespace app\nstructure A { b: B }\n");
    await Bun.write(b, "namespace app\nstructure B {}\n");

    const sent = new Map<string, Diagnostic[]>();
    const connection = {
      sendDiagnostics: (p: { uri: string; diagnostics: Diagnostic[] }) => sent.set(p.uri, p.diagnostics),
      console: { log: () => {} },
    } as unknown as Connection;

    const controller = new WorkspaceController(connection);
    controller.setRoots([dir]);
    const uri = pathToFileURL(b).href;
    controller.markOpen(uri);
    await controller.initialize(() => [TextDocument.create(uri, "aspec", 1, "namespace app\nstructure B {}\n")]);

    expect(sent.get(pathToFileURL(a).href)).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
