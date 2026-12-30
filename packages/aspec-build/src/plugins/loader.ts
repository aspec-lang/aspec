import { AspecError } from "@aspec-lang/aspec-utils";
import { pathToFileURL } from "node:url";
import { ModuleHost } from "./module-host";
import type { AspecPlugin } from "./plugin";

export class AspecPluginLoadError extends AspecError {
  public constructor(message: string, cause?: unknown) {
    super(message, { code: "ASPEC_PLUGIN_LOAD_ERROR", cause });
  }
}

function isAspecPlugin(candidate: unknown): candidate is AspecPlugin {
  return (
    typeof candidate === "object" &&
    candidate !== null &&
    "id" in candidate &&
    typeof (candidate as AspecPlugin).id === "string" &&
    (candidate as AspecPlugin).id.trim().length > 0
  );
}

export async function loadPluginFromSpecifier(specifier: string, rootDir: string): Promise<AspecPlugin> {
  ModuleHost.ensureInitialized();

  let entryPath: string;
  try {
    entryPath = Bun.resolveSync(specifier, rootDir);
  } catch (err) {
    throw new AspecPluginLoadError(
      `Plugin "${specifier}" not found from "${rootDir}". If it is an npm package, install it with \`bun add -d ${specifier}\`.`,
      err,
    );
  }

  let mod: Record<string, unknown>;
  try {
    mod = (await import(pathToFileURL(entryPath).href)) as Record<string, unknown>;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new AspecPluginLoadError(`Failed to import the module of plugin "${specifier}" (${entryPath}): ${detail}`, err);
  }

  const candidate = mod.default ?? mod.plugin;
  if (!isAspecPlugin(candidate)) {
    throw new AspecPluginLoadError(
      `Module "${specifier}" (${entryPath}) must have a default export (export default) or a named "plugin" export that is a valid AspecPlugin object.`,
    );
  }

  // Rend ce plugin partageable en mémoire avec tout autre plugin chargé ensuite
  ModuleHost.registerModule(specifier, mod);

  return candidate;
}
