import { resolveCodegenOptions, type CodegenConstructor } from "@aspec-lang/aspec-codegen";
import type { ModelSession } from "@aspec-lang/aspec-model";
import { dirname, resolve } from "node:path";
import { AspecConfigError, loadBuildConfig } from "../config";
import { loadPluginFromSpecifier, type AspecPlugin } from "../plugins";

export const BUILD_CONFIG_FILENAME = "aspec.build.yaml";

export interface ProjectLoadIssue {
  readonly configPath: string;
  readonly error: unknown;
}

export interface ProjectLoadOptions {
  readonly roots: readonly string[];
  readonly session: ModelSession;
  readonly onPluginLoaded?: (plugin: AspecPlugin) => void;
}

export interface ProjectLoadReport {
  readonly issues: readonly ProjectLoadIssue[];
  readonly codegens: ReadonlyMap<string, CodegenConstructor>;
}

export class ProjectLoader {
  private constructor() {}

  public static async findConfigFiles(roots: readonly string[]): Promise<string[]> {
    const found = new Set<string>();
    const glob = new Bun.Glob(`**/${BUILD_CONFIG_FILENAME}`);

    for (const root of roots) {
      for await (const path of glob.scan({ cwd: root, absolute: true })) {
        if (!path.includes("/node_modules/") && !path.includes("/.aspec/")) {
          found.add(path);
        }
      }
    }

    return [...found].sort();
  }

  public static async loadIntoSession(options: ProjectLoadOptions): Promise<ProjectLoadReport> {
    const issues: ProjectLoadIssue[] = [];
    const codegens = new Map<string, CodegenConstructor>();
    const installedIds = new Set<string>();

    for (const configPath of await this.findConfigFiles(options.roots)) {
      const report = (error: unknown) => {
        issues.push({ configPath, error });
      };

      try {
        const rootDir = dirname(configPath);
        const config = await loadBuildConfig(rootDir);

        for (const specifier of config.dependencies) {
          try {
            const plugin = await loadPluginFromSpecifier(specifier, rootDir);
            if (installedIds.has(plugin.id)) continue;

            for (const trait of plugin.traits ?? []) {
              options.session.traitRegistry.register(trait);
            }
            for (const relativePath of plugin.preludeFiles ?? []) {
              const fullPath = resolve(rootDir, relativePath);
              if (options.session.isReadonlyFile(fullPath)) continue;
              const content = await Bun.file(fullPath).text();
              options.session.addSource(content, fullPath, { readonly: true, content });
            }
            for (const codegenCtor of plugin.codegens ?? []) {
              codegens.set(codegenCtor.id, codegenCtor);
            }

            installedIds.add(plugin.id);
            options.onPluginLoaded?.(plugin);
          } catch (err) {
            report(err);
          }
        }

        for (const [codegenId, rawOpts] of Object.entries(config.plugins)) {
          const ctor = codegens.get(codegenId);
          if (!ctor) {
            report(new AspecConfigError(`Générateur inconnu "${codegenId}" dans "plugins". Ajoutez le paquet correspondant dans "dependencies".`, configPath));
            continue;
          }
          try {
            resolveCodegenOptions(codegenId, ctor.schema, rawOpts, configPath);
          } catch (err) {
            report(err);
          }
        }
      } catch (err) {
        report(err);
      }
    }

    return { issues, codegens };
  }
}
