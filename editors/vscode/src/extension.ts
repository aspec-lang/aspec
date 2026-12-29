import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import * as vscode from "vscode";
import { LanguageClient, TransportKind, type LanguageClientOptions, type ServerOptions } from "vscode-languageclient/node";

let client: LanguageClient | undefined;

function resolveBunBinary(): string {
  const candidates = [
    process.env.BUN_INSTALL ? join(process.env.BUN_INSTALL, "bin", "bun") : undefined,
    join(homedir(), ".bun", "bin", "bun"),
    "/usr/local/bin/bun",
    "/usr/bin/bun",
  ];
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) {
      return candidate;
    }
  }
  return "bun";
}

export function activate(context: vscode.ExtensionContext): void {
  const serverModule = resolve(context.extensionPath, "dist/server.js");
  const bunBin = resolveBunBinary();

  const serverOptions: ServerOptions = {
    run: {
      command: bunBin,
      args: ["run", serverModule, "--stdio"],
      transport: TransportKind.stdio,
    },
    debug: {
      command: bunBin,
      args: ["run", serverModule, "--stdio"],
      transport: TransportKind.stdio,
    },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: [
      { scheme: "file", language: "aspec" },
      { scheme: "aspec-readonly", language: "aspec" },
      { scheme: "file", language: "yaml", pattern: "**/aspec.build.yaml" },
    ],
    synchronize: {
      fileEvents: [vscode.workspace.createFileSystemWatcher("**/*.aspec")],
    },
  };

  client = new LanguageClient("aspecLanguageServer", "Aspec Language Server", serverOptions, clientOptions);

  const readonlyFs: vscode.FileSystemProvider = {
    onDidChangeFile: new vscode.EventEmitter<vscode.FileChangeEvent[]>().event,
    watch: () => new vscode.Disposable(() => {}),
    stat: (): vscode.FileStat => ({
      type: vscode.FileType.File,
      ctime: 0,
      mtime: 0,
      size: 0,
      permissions: vscode.FilePermission.Readonly,
    }),
    readDirectory: () => [],
    createDirectory: () => {},
    async readFile(uri: vscode.Uri): Promise<Uint8Array> {
      if (!client) return new Uint8Array();
      await client.start();
      const text = await client.sendRequest<string>("aspec/readVirtualFile", uri.toString());
      return new TextEncoder().encode(text);
    },
    writeFile: () => {
      throw vscode.FileSystemError.NoPermissions("Read-only Aspec system file");
    },
    delete: () => {
      throw vscode.FileSystemError.NoPermissions("Read-only Aspec system file");
    },
    rename: () => {
      throw vscode.FileSystemError.NoPermissions("Read-only Aspec system file");
    },
  };

  context.subscriptions.push(
    vscode.workspace.registerFileSystemProvider("aspec-readonly", readonlyFs, {
      isReadonly: true,
      isCaseSensitive: true,
    }),
  );

  const languageClient = client;
  let pending: NodeJS.Timeout | undefined;
  let restarting = Promise.resolve();

  // Nouveau processus = session, registre de traits et cache de modules vierges.
  const restart = () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      restarting = restarting
        .then(() => languageClient.restart())
        .catch((error) => void vscode.window.showErrorMessage(`Aspec : redémarrage impossible (${error})`));
    }, 300);
  };

  const buildConfig = vscode.workspace.createFileSystemWatcher("**/aspec.build.yaml");
  context.subscriptions.push(
    buildConfig,
    buildConfig.onDidCreate(restart),
    buildConfig.onDidChange(restart),
    buildConfig.onDidDelete(restart),
    vscode.commands.registerCommand("aspec.restartServer", restart),
  );

  client.start();
}

export function deactivate(): Thenable<void> | undefined {
  return client ? client.stop() : undefined;
}
