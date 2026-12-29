# @aspec-lang/aspec-build

Project configuration loader (`aspec.build.yaml`), dynamic plugin host (`ModuleHost`), workspace discovery (`ProjectLoader`), and build orchestrator (`AspecWorkspace`) for **Aspec**.

## Installation

```bash
bun add @aspec-lang/aspec-build
```

## Configuration (`aspec.build.yaml`)

```yaml
edition: "2026"
sources:
  - models
dependencies:
  - "@aspec-lang/plugin-http"
  - "@aspec-lang/plugin-openapi"
plugins:
  aspec-openapi:
    version: "3.1.0"
    output: "openapi.json"
```

## Programmatic Build Example

```typescript
import { AspecWorkspace } from "@aspec-lang/aspec-build";

const workspace = await AspecWorkspace.create({
  rootDir: process.cwd(),
});

const result = await workspace.build({ throwOnError: true });

for (const [relativePath, content] of result.artifacts) {
  console.log("Generated artifact:", relativePath);
}
```

## Writing an Aspec Plugin (`definePlugin`)

```typescript
import { definePlugin } from "@aspec-lang/aspec-build";
import { resolve } from "node:path";

export default definePlugin({
  id: "my-plugin",
  preludeFiles: [resolve(import.meta.dir, "../resources/traits.aspec")],
  traits: [],
  codegens: [],
});
```

## License

MIT
