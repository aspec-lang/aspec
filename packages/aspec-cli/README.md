# @aspec-lang/aspec-cli

Command-line interface (`aspec`) for initializing, validating, and building **Aspec** projects.

## Installation

```bash
bun add -d @aspec-lang/aspec-cli
```

## Commands

```bash
# Initialize a new Aspec project (aspec.build.yaml + models/main.aspec)
bunx aspec init

# Validate all .aspec models and plugin configurations
bunx aspec validate

# Build aspec.model.json and run all configured codegen plugins
bunx aspec build

# Watch .aspec files and rebuild automatically on change
bunx aspec build --watch
```

## Options

| Flag                  | Description                                                          |
| :-------------------- | :------------------------------------------------------------------- |
| `-p, --project <dir>` | Project root directory (default: `"."`).                             |
| `-o, --out-dir <dir>` | Output directory for generated artifacts (default: `"build/aspec"`). |
| `--clean`             | Remove the output directory before writing artifacts.                |
| `-w, --watch`         | Watch `.aspec` source files and rebuild on change.                   |
| `--force`             | Overwrite existing files during `aspec init`.                        |

## License

MIT
