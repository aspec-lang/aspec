import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { printInfo, printSuccess } from "../ui/reporter";

const DEFAULT_CONFIG = `edition: "2026"
sources:
  - models
dependencies: []
plugins: {}
`;

const DEFAULT_MODEL = `$edition: "2026"

namespace com.example.api

operation GetHealth {
    output := {
        @required
        status: String
    }
}

service ExampleService {
    version: "2026-01-01"
    operations: [GetHealth]
}
`;


export async function runInitCommand(rootDir: string, options: { force?: boolean } = {}): Promise<number> {
  const configPath = resolve(rootDir, "aspec.build.yaml");
  const modelsDir = resolve(rootDir, "models");
  const modelPath = resolve(modelsDir, "main.aspec");

  if (!options.force && (await Bun.file(configPath).exists())) {
    printInfo(`"aspec.build.yaml" existe déjà (utilisez --force pour écraser).`);
    return 1;
  }

  await mkdir(modelsDir, { recursive: true });
  await Bun.write(configPath, DEFAULT_CONFIG);
  await Bun.write(modelPath, DEFAULT_MODEL);

  printSuccess(`Projet Aspec initialisé dans "${rootDir}" (aspec.build.yaml + models/main.aspec).`);
  return 0;
}
