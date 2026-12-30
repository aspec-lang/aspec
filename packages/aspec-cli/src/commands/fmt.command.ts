import { loadBuildConfig } from "@aspec-lang/aspec-build";
import { formatAspec } from "@aspec-lang/aspec-model";
import { stat } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { printInfo, printSuccess, printUnknownError } from "../ui/reporter";

export async function runFmtCommand(rootDir: string, options: { check?: boolean } = {}): Promise<number> {
  try {
    const config = await loadBuildConfig(rootDir);
    const glob = new Bun.Glob("**/*.aspec");
    const files = new Set<string>();

    for (const source of config.sources) {
      const fullPath = resolve(rootDir, source);
      if ((await stat(fullPath)).isFile()) {
        files.add(fullPath);
        continue;
      }
      for await (const file of glob.scan({ cwd: fullPath, absolute: true })) {
        if (!file.includes("/node_modules/")) files.add(file);
      }
    }

    let changed = 0;
    for (const file of [...files].sort()) {
      const original = await Bun.file(file).text();
      const formatted = formatAspec(original);
      if (formatted === original) continue;

      changed++;
      if (!options.check) await Bun.write(file, formatted);
      printInfo(`${options.check ? "Needs formatting" : "Formatted"}: ${relative(rootDir, file)}`);
    }

    if (options.check && changed > 0) return 1;
    printSuccess(options.check ? `All ${files.size} file(s) are formatted.` : `Formatted ${changed} of ${files.size} file(s).`);
    return 0;
  } catch (err) {
    printUnknownError(err, rootDir);
    return 1;
  }
}
