// import { parseBuildConfig, ProjectLoader } from "@aspec-lang/aspec-build";
// import type { CodegenConstructor } from "@aspec-lang/aspec-codegen";
// import { ModelSession, ModelValidator, Prelude } from "@aspec-lang/aspec-model";
// import { resolve } from "node:path";
// import { fileURLToPath, pathToFileURL } from "node:url";
// import type { TextDocument } from "vscode-languageserver-textdocument";
// import { FileChangeType, type Connection, type Diagnostic, type FileEvent } from "vscode-languageserver/node";
// import { DiagnosticMapper } from "../diagnostics";

// export class WorkspaceController {
//   public readonly session: ModelSession;
//   public readonly validator: ModelValidator;

//   private readonly $openUris = new Set<string>();
//   private readonly $knownUris = new Set<string>();
//   private $workspaceRoots: string[] = [];
//   private $projectDiagnostics = new Map<string, Diagnostic[]>();
//   private $codegens: ReadonlyMap<string, CodegenConstructor> = new Map();

//   public constructor(private readonly connection: Connection) {
//     this.session = new ModelSession(undefined, { minimalPrelude: false });
//     this.validator = new ModelValidator();
//     this.session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });
//   }

//   public get codegens(): ReadonlyMap<string, CodegenConstructor> {
//     return this.$codegens;
//   }

//   public setRoots(roots: string[]): void {
//     this.$workspaceRoots = roots;
//   }

//   public uriToFileId(uri: string): string {
//     if (uri === Prelude.uri) return uri;
//     try {
//       const fileUri = uri.replace(/^aspec-readonly:\/*/, "file:///");
//       return fileUri.startsWith("file://") ? fileURLToPath(fileUri) : uri;
//     } catch {
//       return uri;
//     }
//   }

//   public async initialize(openDocuments: readonly TextDocument[]): Promise<void> {
//     const report = await ProjectLoader.loadIntoSession({
//       roots: this.$workspaceRoots,
//       session: this.session,
//       onPluginLoaded: (plugin) => this.connection.console.log(`[aspec] dépendance chargée : ${plugin.id}`),
//     });

//     this.$codegens = report.codegens;
//     this.$projectDiagnostics = new Map();

//     for (const issue of report.issues) {
//       const uri = pathToFileURL(issue.configPath).href;
//       const list = this.$projectDiagnostics.get(uri) ?? [];
//       list.push(...DiagnosticMapper.fromUnknown(issue.error));
//       this.$projectDiagnostics.set(uri, list);
//     }

//     for (const [uri, diagnostics] of this.$projectDiagnostics) {
//       this.connection.sendDiagnostics({ uri, diagnostics });
//     }

//     await this.indexWorkspaceFiles();
//     for (const doc of openDocuments) {
//       this.validateDocument(doc);
//     }
//   }

//   public markOpen(uri: string): void {
//     this.$openUris.add(uri);
//   }

//   public markClosed(uri: string): void {
//     this.$openUris.delete(uri);
//   }

//   public async handleWatchedChanges(changes: readonly FileEvent[]): Promise<void> {
//     for (const change of changes) {
//       const fileId = this.uriToFileId(change.uri);
//       if (!fileId.endsWith(".aspec") || this.session.isReadonlyFile(fileId)) continue;

//       if (change.type === FileChangeType.Deleted) {
//         this.$knownUris.delete(change.uri);
//         this.session.removeFile(fileId);
//         this.connection.sendDiagnostics({ uri: change.uri, diagnostics: [] });
//       } else if (!this.$openUris.has(change.uri)) {
//         await this.loadFileFromDisk(fileId, change.uri);
//       }
//     }
//     this.revalidateAll();
//   }

//   public validateDocument(doc: TextDocument): void {
//     const fileId = this.uriToFileId(doc.uri);

//     if (fileId.endsWith("aspec.build.yaml")) {
//       try {
//         parseBuildConfig(doc.getText(), fileId);
//         this.connection.sendDiagnostics({ uri: doc.uri, diagnostics: this.$projectDiagnostics.get(doc.uri) ?? [] });
//       } catch (err) {
//         this.connection.sendDiagnostics({ uri: doc.uri, diagnostics: DiagnosticMapper.fromUnknown(err) });
//       }
//       return;
//     }

//     if (this.session.isReadonlyFile(fileId)) return;
//     this.$knownUris.add(doc.uri);

//     try {
//       this.session.addSource(doc.getText(), fileId);
//       this.revalidateAll();
//     } catch (err) {
//       this.connection.sendDiagnostics({ uri: doc.uri, diagnostics: DiagnosticMapper.fromUnknown(err) });
//     }
//   }

//   private async indexWorkspaceFiles(): Promise<void> {
//     const glob = new Bun.Glob("**/*.aspec");
//     for (const root of this.$workspaceRoots) {
//       for await (const relPath of glob.scan({ cwd: root, absolute: true })) {
//         if (relPath.includes("/node_modules/") || relPath.includes("/.aspec/")) continue;
//         const uri = pathToFileURL(resolve(relPath)).href;
//         this.$knownUris.add(uri);
//         if (!this.$openUris.has(uri)) {
//           await this.loadFileFromDisk(relPath, uri);
//         }
//       }
//     }
//     this.revalidateAll();
//   }

//   private async loadFileFromDisk(fileId: string, uri: string): Promise<void> {
//     if (this.session.isReadonlyFile(fileId)) return;
//     this.$knownUris.add(uri);
//     try {
//       const file = Bun.file(fileId);
//       if (!(await file.exists())) return;
//       this.session.addSource(await file.text(), fileId);
//     } catch (err) {
//       this.connection.sendDiagnostics({ uri, diagnostics: DiagnosticMapper.fromUnknown(err) });
//     }
//   }

//   private revalidateAll(): void {
//     const allErrors = this.validator.validateSession(this.session);
//     for (const uri of this.$knownUris) {
//       const fileId = this.uriToFileId(uri);
//       const fileErrors = allErrors.filter((e) => e.location?.file === fileId);
//       this.connection.sendDiagnostics({
//         uri,
//         diagnostics: fileErrors.map((e) => DiagnosticMapper.fromAspecError(e)),
//       });
//     }
//   }
// }

import { loadBuildConfig, parseBuildConfig, ProjectLoader } from "@aspec-lang/aspec-build";
import type { CodegenConstructor } from "@aspec-lang/aspec-codegen";
import { ModelSession, ModelValidator, Prelude } from "@aspec-lang/aspec-model";
import { stat } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { FileChangeType, type Connection, type Diagnostic, type FileEvent } from "vscode-languageserver/node";
import { DiagnosticMapper } from "../diagnostics";

const BUILD_CONFIG = "aspec.build.yaml";

const isIgnored = (path: string) => path.includes("/node_modules/") || path.includes("/.aspec/");

/** Un modèle isolé : sa session, ses dépendances et les chemins de ses `sources`. */
class Project {
  public readonly session = new ModelSession(undefined, { minimalPrelude: false });
  public readonly validator = new ModelValidator();
  public codegens: ReadonlyMap<string, CodegenConstructor> = new Map();

  public constructor(
    public readonly sources: readonly string[],
    public readonly configPath?: string,
  ) {
    this.session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });
  }

  public includes(fileId: string): boolean {
    return this.sources.some((source) => fileId === source || fileId.startsWith(source + sep));
  }

  /** Les fichiers désignés par `sources`, et eux seuls. */
  public async collectFiles(): Promise<string[]> {
    const files = new Set<string>();
    const glob = new Bun.Glob("**/*.aspec");

    for (const source of this.sources) {
      const info = await stat(source).catch(() => undefined);
      if (info?.isFile()) files.add(source);
      else if (info?.isDirectory()) {
        for await (const path of glob.scan({ cwd: source, absolute: true })) {
          if (!isIgnored(path)) files.add(path);
        }
      }
    }

    return [...files].sort();
  }
}

export class WorkspaceController {
  private readonly $openUris = new Set<string>();
  private readonly $knownUris = new Set<string>();
  /** Fichiers qui ne parsent pas : leurs erreurs doivent survivre aux revalidations. */
  private readonly $parseErrors = new Map<string, Diagnostic[]>();
  private readonly $projectDiagnostics = new Map<string, Diagnostic[]>();
  /** Fichiers ouverts hors de toutes les `sources` : chacun vit seul avec le prelude. */
  private readonly $standalone = new Map<string, Project>();
  private $projects: Project[] = [];
  private $workspaceRoots: string[] = [];
  private $ready = false;

  public constructor(private readonly connection: Connection) {}

  public setRoots(roots: string[]): void {
    this.$workspaceRoots = roots;
  }

  public uriToFileId(uri: string): string {
    if (uri === Prelude.uri) return uri;
    try {
      const fileUri = uri.replace(/^aspec-readonly:\/*/, "file:///");
      return fileUri.startsWith("file://") ? fileURLToPath(fileUri) : uri;
    } catch {
      return uri;
    }
  }

  /** Session à utiliser pour la complétion, le hover et la navigation. */
  public sessionFor(fileId: string): ModelSession {
    // Un fichier verrouillé (prelude d'un plugin) appartient au projet qui l'a chargé.
    const loader = this.$projects.find((p) => p.session.isReadonlyFile(fileId));
    return (loader ?? this.ownersOf(fileId)[0]!).session;
  }

  /** Générateurs disponibles pour la complétion d'un `aspec.build.yaml`. */
  public codegensFor(configPath: string): ReadonlyMap<string, CodegenConstructor> {
    return this.$projects.find((p) => p.configPath === configPath)?.codegens ?? new Map();
  }

  public async initialize(openDocuments: readonly TextDocument[]): Promise<void> {
    const configPaths = await ProjectLoader.findConfigFiles(this.$workspaceRoots);
    // Les projets imbriqués (chemins les plus longs) passent en premier.
    configPaths.sort((a, b) => b.length - a.length);

    if (configPaths.length === 0) {
      // Sans configuration, le workspace entier forme un seul projet.
      this.$projects = [new Project(this.$workspaceRoots)];
    } else {
      for (const configPath of configPaths) {
        await this.loadProject(configPath);
      }
    }

    for (const [uri, diagnostics] of this.$projectDiagnostics) {
      this.connection.sendDiagnostics({ uri, diagnostics });
    }

    for (const project of this.$projects) {
      for (const fileId of await project.collectFiles()) {
        const uri = pathToFileURL(fileId).href;
        if (this.$openUris.has(uri)) this.$knownUris.add(uri);
        else await this.loadFileFromDisk([project], fileId, uri);
      }
    }

    this.$ready = true;
    for (const doc of openDocuments) {
      this.validateDocument(doc);
    }
    this.revalidateAll();
  }

  public markOpen(uri: string): void {
    this.$openUris.add(uri);
  }

  public markClosed(uri: string): void {
    this.$openUris.delete(uri);

    const fileId = this.uriToFileId(uri);
    if (!fileId.endsWith(".aspec") || this.declaring(fileId).length > 0) return;

    // Fichier orphelin : sa session disparaît avec lui.
    this.$standalone.delete(fileId);
    this.$knownUris.delete(uri);
    this.$parseErrors.delete(uri);
    this.connection.sendDiagnostics({ uri, diagnostics: [] });
  }

  public async handleWatchedChanges(changes: readonly FileEvent[]): Promise<void> {
    for (const change of changes) {
      const fileId = this.uriToFileId(change.uri);
      if (!fileId.endsWith(".aspec")) continue;

      // Hors de toutes les `sources` : ignoré tant que le fichier n'est pas ouvert.
      const owners = this.declaring(fileId).filter((p) => !p.session.isReadonlyFile(fileId));
      if (owners.length === 0) continue;

      if (change.type === FileChangeType.Deleted) {
        for (const project of owners) project.session.removeFile(fileId);
        this.$knownUris.delete(change.uri);
        this.$parseErrors.delete(change.uri);
        this.connection.sendDiagnostics({ uri: change.uri, diagnostics: [] });
      } else if (!this.$openUris.has(change.uri)) {
        await this.loadFileFromDisk(owners, fileId, change.uri);
      }
    }
    this.revalidateAll();
  }

  public validateDocument(doc: TextDocument): void {
    const fileId = this.uriToFileId(doc.uri);

    if (fileId.endsWith(BUILD_CONFIG)) {
      try {
        parseBuildConfig(doc.getText(), fileId);
        this.connection.sendDiagnostics({ uri: doc.uri, diagnostics: this.$projectDiagnostics.get(doc.uri) ?? [] });
      } catch (err) {
        this.connection.sendDiagnostics({ uri: doc.uri, diagnostics: DiagnosticMapper.fromUnknown(err) });
      }
      return;
    }

    // Avant le chargement des projets, on ne sait pas encore à qui appartient le fichier.
    if (!this.$ready || this.sessionFor(fileId).isReadonlyFile(fileId)) return;

    this.addToProjects(this.ownersOf(fileId), fileId, doc.uri, doc.getText());
    this.revalidateAll();
  }

  private declaring(fileId: string): Project[] {
    return this.$projects.filter((p) => p.includes(fileId));
  }

  private ownersOf(fileId: string): Project[] {
    const owners = this.declaring(fileId);
    if (owners.length > 0) return owners;

    let solo = this.$standalone.get(fileId);
    if (!solo) {
      solo = new Project([fileId]);
      this.$standalone.set(fileId, solo);
    }
    return [solo];
  }

  private async loadProject(configPath: string): Promise<void> {
    const uri = pathToFileURL(configPath).href;
    const diagnostics: Diagnostic[] = [];
    this.$projectDiagnostics.set(uri, diagnostics);

    try {
      const rootDir = dirname(configPath);
      const config = await loadBuildConfig(rootDir);
      const sources = config.sources.map((source) => resolve(rootDir, source));
      const project = new Project(sources, configPath);

      const report = await ProjectLoader.loadIntoSession({
        roots: [rootDir],
        session: project.session,
        onPluginLoaded: (plugin) => this.connection.console.log(`[aspec] dépendance chargée : ${plugin.id}`),
      });
      project.codegens = report.codegens;

      // Un projet imbriqué signale lui-même ses erreurs.
      for (const issue of report.issues) {
        if (issue.configPath === configPath) diagnostics.push(...DiagnosticMapper.fromUnknown(issue.error));
      }

      for (const source of sources) {
        if (!(await stat(source).catch(() => undefined))) {
          diagnostics.push(...DiagnosticMapper.fromUnknown(new Error(`Source introuvable : "${source}".`)));
        }
      }

      this.$projects.push(project);
    } catch (err) {
      diagnostics.push(...DiagnosticMapper.fromUnknown(err));
    }
  }

  private async loadFileFromDisk(owners: Project[], fileId: string, uri: string): Promise<void> {
    const file = Bun.file(fileId);
    if (!(await file.exists())) return;
    this.addToProjects(owners, fileId, uri, await file.text());
  }

  private addToProjects(owners: Project[], fileId: string, uri: string, content: string): void {
    // Un prelude de plugin placé dans `sources` est déjà chargé, et verrouillé.
    const writable = owners.filter((p) => !p.session.isReadonlyFile(fileId));
    if (writable.length === 0) return;

    this.$knownUris.add(uri);
    try {
      for (const project of writable) project.session.addSource(content, fileId);
      this.$parseErrors.delete(uri);
    } catch (err) {
      const diagnostics = DiagnosticMapper.fromUnknown(err);
      this.$parseErrors.set(uri, diagnostics);
      this.connection.sendDiagnostics({ uri, diagnostics });
    }
  }

  private revalidateAll(): void {
    const cache = new Map<Project, ReturnType<ModelValidator["validateSession"]>>();
    const errorsOf = (project: Project) => {
      let errors = cache.get(project);
      if (!errors) {
        errors = project.validator.validateSession(project.session);
        cache.set(project, errors);
      }
      return errors;
    };

    for (const uri of this.$knownUris) {
      const fileId = this.uriToFileId(uri);
      const broken = this.$parseErrors.get(uri);
      // Un fichier partagé par deux projets ne doit pas afficher deux fois la même erreur.
      const unique = new Map<string, Diagnostic>();

      if (!broken) {
        for (const project of this.ownersOf(fileId)) {
          for (const error of errorsOf(project)) {
            if (error.location?.file !== fileId) continue;
            unique.set(`${error.location.line}:${error.location.column}:${error.message}`, DiagnosticMapper.fromAspecError(error));
          }
        }
      }

      this.connection.sendDiagnostics({ uri, diagnostics: broken ?? [...unique.values()] });
    }
  }
}
