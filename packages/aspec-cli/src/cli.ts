import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { runBuildCommand, runFmtCommand, runInitCommand, runValidateCommand } from "./commands";

const HELP_TEXT = `
Usage: aspec <command> [options]

Commands:
  init        Initialize a new Aspec project (aspec.build.yaml + models/main.aspec)
  validate    Validate all .aspec models of the project
  fmt         Format all .aspec files (--check to verify only)
  build       Validate the model, run the plugins and generate aspec.model.json + artifacts

Options:
  -p, --project <dir>   Project root directory (default: ".")
  -o, --out-dir <dir>   Output folder for artifacts (default: "build/aspec")
      --clean           Delete the output folder before writing
  -w, --watch           Watch .aspec files and rebuild automatically
      --force           Overwrite existing files during "init"
      --check           With "fmt": fail if a file is not formatted
  -h, --help            Show this help
`.trim();

export async function runCli(argv: readonly string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      project: { type: "string", short: "p", default: "." },
      "out-dir": { type: "string", short: "o", default: "build/aspec" },
      clean: { type: "boolean", default: false },
      watch: { type: "boolean", short: "w", default: false },
      force: { type: "boolean", default: false },
      check: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const command = positionals[0];
  if (values.help || !command || command === "help") {
    console.log(HELP_TEXT);
    return 0;
  }

  const rootDir = resolve(process.cwd(), values.project);

  switch (command) {
    case "init":
      return runInitCommand(rootDir, { force: values.force });
    case "fmt":
      return runFmtCommand(rootDir, { check: values.check });
    case "validate":
      return runValidateCommand(rootDir);
    case "build":
      return runBuildCommand(rootDir, {
        outDir: values["out-dir"],
        clean: values.clean,
        watch: values.watch,
      });
    default:
      console.error(`Commande inconnue : "${command}".\n`);
      console.log(HELP_TEXT);
      return 1;
  }
}
