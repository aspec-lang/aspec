import { join, resolve } from "node:path";

interface PackageManifest {
  readonly name: string;
  readonly version: string;
  readonly private?: boolean;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

interface WorkspacePackage {
  readonly dir: string;
  readonly manifest: PackageManifest;
}

class WorkspacePublisher {
  private readonly $rootDir: string;
  private readonly $dryRun: boolean;
  private readonly $packages = new Map<string, WorkspacePackage>();

  public constructor(rootDir: string, dryRun = false) {
    this.$rootDir = rootDir;
    this.$dryRun = dryRun;
  }

  public async loadPackages(): Promise<void> {
    const glob = new Bun.Glob("packages/*/package.json");
    for await (const relPath of glob.scan({ cwd: this.$rootDir, absolute: false })) {
      const fullPath = resolve(this.$rootDir, relPath);
      const manifest = (await Bun.file(fullPath).json()) as PackageManifest;
      if (manifest.private) continue;

      this.$packages.set(manifest.name, {
        dir: resolve(this.$rootDir, relPath, ".."),
        manifest,
      });
    }
  }

  /**
   * Tri topologique automatique basé sur les dépendances internes `@aspec-lang/*`.
   */
  public resolvePublishOrder(): WorkspacePackage[] {
    const visited = new Set<string>();
    const visiting = new Set<string>();
    const ordered: WorkspacePackage[] = [];

    const visit = (pkgName: string) => {
      if (visited.has(pkgName)) return;
      if (visiting.has(pkgName)) {
        throw new Error(`Cycle de dépendance détecté autour de "${pkgName}".`);
      }

      const pkg = this.$packages.get(pkgName);
      if (!pkg) return;

      visiting.add(pkgName);
      const allDeps = {
        ...pkg.manifest.dependencies,
        ...pkg.manifest.peerDependencies,
      };

      for (const depName of Object.keys(allDeps)) {
        if (this.$packages.has(depName)) {
          visit(depName);
        }
      }

      visiting.delete(pkgName);
      visited.add(pkgName);
      ordered.push(pkg);
    };

    for (const pkgName of [...this.$packages.keys()].sort()) {
      visit(pkgName);
    }

    return ordered;
  }

  private async isAlreadyPublished(name: string, version: string): Promise<boolean> {
    const encoded = name.replace("/", "%2f");
    const response = await fetch(`https://npmjs.org/${encoded}/${version}`);
    return response.ok;
  }

  public async publishAll(): Promise<void> {
    await this.loadPackages();
    const ordered = this.resolvePublishOrder();

    console.log(`Ordre de publication résolu (${ordered.length} packages) :`);
    for (const pkg of ordered) {
      console.log(`  - ${pkg.manifest.name}@${pkg.manifest.version}`);
    }
    console.log("");

    for (const pkg of ordered) {
      const { name, version } = pkg.manifest;

      if (!this.$dryRun && (await this.isAlreadyPublished(name, version))) {
        console.log(`⏭️  ${name}@${version} est déjà publié sur npm — ignoré.`);
        continue;
      }

      console.log(`📦 Publication de ${name}@${version}...`);
      const args = ["bun", "publish", "--access", "public"];
      if (this.$dryRun) args.push("--dry-run");

      const proc = Bun.spawn(args, {
        cwd: pkg.dir,
        stdout: "inherit",
        stderr: "inherit",
        env: process.env,
      });

      const exitCode = await proc.exited;
      if (exitCode !== 0) {
        throw new Error(`Échec de publication pour ${name}@${version} (code ${exitCode}).`);
      }
    }

    console.log("\n✅ Publication terminée avec succès.");
  }
}

const dryRun = process.argv.includes("--dry-run");
const publisher = new WorkspacePublisher(process.cwd(), dryRun);
await publisher.publishAll();
