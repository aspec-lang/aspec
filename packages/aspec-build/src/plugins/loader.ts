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
      `Plugin introuvable "${specifier}" depuis "${rootDir}". S'il s'agit d'un paquet npm, installez-le avec \`bun add -d ${specifier}\`.`,
      err,
    );
  }

  let mod: Record<string, unknown>;
  try {
    mod = (await import(pathToFileURL(entryPath).href)) as Record<string, unknown>;
  } catch (err) {
    throw new AspecPluginLoadError(`Impossible d'importer le module du plugin "${specifier}" (${entryPath}).`, err);
  }

  const candidate = mod.default ?? mod.plugin;
  if (!isAspecPlugin(candidate)) {
    throw new AspecPluginLoadError(
      `Le module "${specifier}" (${entryPath}) doit exporter par défaut (export default) ou nommer "plugin" un objet AspecPlugin valide.`,
    );
  }

  // Rend ce plugin partageable en mémoire avec tout autre plugin chargé ensuite
  ModuleHost.registerModule(specifier, mod);

  return candidate;
}
