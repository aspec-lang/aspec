import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { runBuildCommand, runInitCommand, runValidateCommand } from "./commands";

const HELP_TEXT = `
Usage: aspec <command> [options]

Commandes:
  init        Initialise un nouveau projet Aspec (aspec.build.yaml + models/main.aspec)
  validate    Valide tous les modèles .aspec du projet
  build       Valide le modèle, exécute les plugins et génère aspec.model.json + artefacts

Options:
  -p, --project <dir>   Répertoire racine du projet (défaut: ".")
  -o, --out-dir <dir>   Dossier de sortie des artefacts (défaut: "build/aspec")
      --clean           Supprime le dossier de sortie avant d'écrire
  -w, --watch           Surveille les fichiers .aspec et recompile automatiquement
      --force           Écrase les fichiers existants lors de "init"
  -h, --help            Affiche cette aide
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
