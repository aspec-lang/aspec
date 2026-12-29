import { AspecWorkspace } from "@aspec-lang/aspec-build";
import { watch } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { printError, printInfo, printSuccess, printUnknownError } from "../ui/reporter";

export interface BuildCommandOptions {
  readonly outDir?: string;
  readonly clean?: boolean;
  readonly watch?: boolean;
}

async function executeBuildOnce(workspace: AspecWorkspace, outDir: string, clean: boolean): Promise<boolean> {
  const start = performance.now();
  const result = await workspace.build();

  if (result.errors.length > 0) {
    for (const err of result.errors) {
      printError(err, workspace.rootDir);
    }
    return false;
  }

  if (clean) {
    await rm(outDir, { recursive: true, force: true });
  }

  for (const [relPath, content] of result.artifacts) {
    const targetPath = resolve(outDir, relPath);
    await mkdir(dirname(targetPath), { recursive: true });
    await Bun.write(targetPath, content);
    printInfo(`Écrit : ${relPath}`);
  }

  printSuccess(`Build terminé (${result.artifacts.size} artefact${result.artifacts.size > 1 ? "s" : ""})`, performance.now() - start);
  return true;
}

export async function runBuildCommand(rootDir: string, options: BuildCommandOptions = {}): Promise<number> {
  const outDir = resolve(rootDir, options.outDir ?? "build/aspec");

  let workspace: AspecWorkspace;
  try {
    workspace = await AspecWorkspace.create({ rootDir });
  } catch (err) {
    printUnknownError(err, rootDir);
    return 1;
  }

  const ok = await executeBuildOnce(workspace, outDir, Boolean(options.clean));
  if (!options.watch) {
    return ok ? 0 : 1;
  }

  printInfo(`Mode watch actif sur ${workspace.config.sources.join(", ")}... (Ctrl+C pour quitter)`);

  let timer: Timer | undefined;
  const triggerRebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await executeBuildOnce(workspace, outDir, false);
      } catch (err) {
        printUnknownError(err, workspace.rootDir);
      }
    }, 150);
  };

  for (const entry of workspace.config.sources) {
    const fullEntry = resolve(workspace.rootDir, entry);
    watch(fullEntry, { recursive: true }, (_event, filename) => {
      if (filename?.endsWith(".aspec")) {
        triggerRebuild();
      }
    });
  }

  // Maintenir le processus actif en mode --watch
  await new Promise(() => {});
  return 0;
}
