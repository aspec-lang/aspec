import { AspecError } from "@aspec-lang/aspec-utils";
import { resolve } from "node:path";
import type { AspecBuildConfig } from "./schema";

export class AspecConfigError extends AspecError {
  public constructor(message: string, file?: string) {
    super(message, {
      code: "ASPEC_CONFIG_ERROR",
      location: file ? { file, line: 1, column: 1 } : undefined,
    });
  }
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

export function parseBuildConfig(yamlContent: string, file?: string): AspecBuildConfig {
  let raw: unknown;
  try {
    raw = Bun.YAML.parse(yamlContent);
  } catch (err) {
    throw new AspecConfigError(`YAML invalide : ${err instanceof Error ? err.message : String(err)}`, file);
  }

  if (!isRecord(raw)) {
    throw new AspecConfigError("Le fichier de configuration doit contenir un objet YAML.", file);
  }

  const edition = raw.edition;
  if (typeof edition !== "string" || edition.trim().length === 0) {
    throw new AspecConfigError(`Le champ "edition" (ex: "2026") est requis.`, file);
  }

  const rawSources = raw.sources;
  if (!Array.isArray(rawSources) || rawSources.length === 0 || !rawSources.every((item) => typeof item === "string" && item.trim().length > 0)) {
    throw new AspecConfigError(`Le champ "sources" doit être un tableau non vide de chemins (ex: ["models"]).`, file);
  }

  const rawDeps = raw.dependencies ?? [];
  if (!Array.isArray(rawDeps) || !rawDeps.every((d) => typeof d === "string" && d.trim().length > 0)) {
    throw new AspecConfigError(`Le champ "dependencies" doit être une liste de noms de paquets ou de chemins locaux.`, file);
  }

  const plugins: Record<string, Record<string, unknown>> = {};
  if (raw.plugins !== undefined) {
    if (!isRecord(raw.plugins)) {
      throw new AspecConfigError(`Le champ "plugins" doit être un objet indexé par l'identifiant du générateur.`, file);
    }
    for (const [codegenId, pluginOpts] of Object.entries(raw.plugins)) {
      if (pluginOpts === undefined || pluginOpts === null) {
        plugins[codegenId] = {};
      } else if (isRecord(pluginOpts)) {
        plugins[codegenId] = pluginOpts;
      } else {
        throw new AspecConfigError(`plugins["${codegenId}"] doit être un objet d'options.`, file);
      }
    }
  }

  return {
    edition,
    sources: Object.freeze(rawSources.map((s) => s.trim())),
    dependencies: Object.freeze(rawDeps.map((d) => d.trim())),
    plugins: Object.freeze(plugins),
  };
}

export async function loadBuildConfig(rootDir: string, configFileName = "aspec.build.yaml"): Promise<AspecBuildConfig> {
  const fullPath = resolve(rootDir, configFileName);
  const file = Bun.file(fullPath);

  if (!(await file.exists())) {
    throw new AspecConfigError(`Fichier de configuration introuvable : "${fullPath}".`, fullPath);
  }

  const content = await file.text();
  return parseBuildConfig(content, fullPath);
}
