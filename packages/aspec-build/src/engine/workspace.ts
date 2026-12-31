import { resolveCodegenOptions, type CodegenConstructor } from "@aspec-lang/aspec-codegen";
import { ModelSession, ModelValidator, Prelude, serializeModel, ServiceShape } from "@aspec-lang/aspec-model";
import { AspecErrors, type AspecValidationError } from "@aspec-lang/aspec-utils";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { AspecConfigError, loadBuildConfig, type AspecBuildConfig } from "../config";
import { loadPluginFromSpecifier, ModuleHost, type AspecPlugin } from "../plugins";

export interface AspecWorkspaceOptions {
  readonly rootDir: string;
  readonly config?: AspecBuildConfig;
  readonly prelude?: {
    readonly path?: string;
    readonly content?: string;
  };
  readonly extraPlugins?: readonly AspecPlugin[];
}

export interface BuildResult {
  readonly errors: readonly AspecValidationError[];
  readonly artifacts: ReadonlyMap<string, string | Uint8Array>;
}

export class AspecWorkspace {
  public readonly rootDir: string;
  public readonly config: AspecBuildConfig;
  public readonly session: ModelSession;
  public readonly validator: ModelValidator;

  private $sourceFiles: readonly string[] = [];

  private readonly $plugins: AspecPlugin[] = [];
  private readonly $codegens = new Map<string, CodegenConstructor>();
  private readonly $artifacts = new Map<string, string | Uint8Array>();
  private $initialized = false;

  private constructor(rootDir: string, config: AspecBuildConfig) {
    this.rootDir = rootDir;
    this.config = config;
    this.session = new ModelSession(undefined, { minimalPrelude: false });
    this.validator = new ModelValidator();
  }

  public get codegens(): ReadonlyMap<string, CodegenConstructor> {
    return this.$codegens;
  }

  public static async create(options: AspecWorkspaceOptions): Promise<AspecWorkspace> {
    const rootDir = resolve(options.rootDir);
    const config = options.config ?? (await loadBuildConfig(rootDir));
    const workspace = new AspecWorkspace(rootDir, config);

    await workspace.init(options);
    return workspace;
  }

  private async init(options: AspecWorkspaceOptions): Promise<void> {
    if (this.$initialized) return;

    ModuleHost.ensureInitialized();

    // 1. Charger le prelude officiel verrouillé (`aspec.prelude`) directement via Prelude
    this.session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });

    // 1b. Charger un éventuel prélude additionnel (ex: tests)
    if (options.prelude?.content !== undefined) {
      const preludeId = options.prelude.path ?? "aspec:extra-prelude.aspec";
      this.session.addSource(options.prelude.content, preludeId, {
        readonly: true,
        content: options.prelude.content,
      });
    } else if (options.prelude?.path) {
      const fullPath = resolve(this.rootDir, options.prelude.path);
      const content = await Bun.file(fullPath).text();
      this.session.addSource(content, fullPath, { readonly: true, content });
    }

    // 2. Charger les dépendances déclarées dans `dependencies` + plugins programmatiques
    for (const specifier of this.config.dependencies) {
      const plugin = await loadPluginFromSpecifier(specifier, this.rootDir);
      this.$plugins.push(plugin);
    }
    if (options.extraPlugins) {
      this.$plugins.push(...options.extraPlugins);
    }

    // 3. Enregistrer les traits, fichiers préludes et codegens de chaque plugin
    for (const plugin of this.$plugins) {
      if (plugin.traits) {
        for (const traitCtor of plugin.traits) {
          this.session.traitRegistry.register(traitCtor);
        }
      }
      if (plugin.preludeFiles) {
        for (const pFile of plugin.preludeFiles) {
          const fullPath = resolve(this.rootDir, pFile);
          if (this.session.isReadonlyFile(fullPath)) continue;
          const content = await Bun.file(fullPath).text();
          this.session.addSource(content, fullPath, { readonly: true, content });
        }
      }
      if (plugin.codegens) {
        for (const codegenCtor of plugin.codegens) {
          this.$codegens.set(codegenCtor.id, codegenCtor);
        }
      }
    }

    // 4. Vérifier que chaque générateur activé sous `plugins:` existe dans `dependencies`
    const configFile = resolve(this.rootDir, "aspec.build.yaml");
    for (const codegenId of Object.keys(this.config.plugins)) {
      if (!this.$codegens.has(codegenId)) {
        throw new AspecConfigError(`Unknown generator "${codegenId}" in "plugins". Add the matching package to "dependencies".`, configFile);
      }
    }

    this.$initialized = true;
  }

  public async build(options: { throwOnError?: boolean } = {}): Promise<BuildResult> {
    this.$artifacts.clear();
    const files = await this.collectSourceFiles();

    for (const previous of this.$sourceFiles) {
      if (!files.includes(previous)) this.session.removeFile(previous);
    }
    this.$sourceFiles = files;

    for (const filePath of files) {
      const content = await Bun.file(filePath).text();
      this.session.addSource(content, filePath);
    }

    const errors = this.validator.validateSession(this.session);
    if (options.throwOnError && errors.length > 0) {
      throw new AspecErrors(errors);
    }

    if (errors.length === 0) {
      const modelJson = serializeModel(this.session, { edition: this.config.edition });
      this.$artifacts.set("aspec.model.json", JSON.stringify(modelJson, null, 2));

      const services = [...this.session.getAllShapes().values()].filter((s): s is ServiceShape => s instanceof ServiceShape);
      const configFile = resolve(this.rootDir, "aspec.build.yaml");

      for (const [codegenId, rawOptions] of Object.entries(this.config.plugins)) {
        const CodegenCtor = this.$codegens.get(codegenId)!;
        const resolvedOptions = resolveCodegenOptions(codegenId, CodegenCtor.schema, rawOptions, configFile);
        const generator = new CodegenCtor();

        await generator.generate({
          edition: this.config.edition,
          rootDir: this.rootDir,
          options: resolvedOptions,
          session: this.session,
          services,
          emitArtifact: (relativePath, content) => {
            this.$artifacts.set(relativePath, content);
          },
        });
      }
    }

    return {
      errors,
      artifacts: new Map(this.$artifacts),
    };
  }

  private async collectSourceFiles(): Promise<string[]> {
    const collected = new Set<string>();
    const glob = new Bun.Glob("**/*.aspec");

    for (const entry of this.config.sources) {
      const fullEntry = resolve(this.rootDir, entry);
      const info = await stat(fullEntry);

      if (info.isFile()) {
        collected.add(fullEntry);
      } else if (info.isDirectory()) {
        for await (const relPath of glob.scan({ cwd: fullEntry, absolute: true })) {
          collected.add(relPath);
        }
      }
    }

    return [...collected].sort();
  }
}
