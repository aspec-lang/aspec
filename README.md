<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/_static/aspec-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/_static/aspec-light.svg">
    <img alt="Aspec Logo" src="docs/_static/aspec-light.svg" width="96" height="96">
  </picture>

  <h1>Aspec</h1>

  <p>
    <strong>A clean, protocol-agnostic Interface Definition Language (IDL) and extensible code generation engine for modern APIs and distributed systems.</strong>
  </p>

  <p>
    <a href="#quick-start">Quick Start</a> •
    <a href="#why-aspec">Why Aspec</a> •
    <a href="#packages">Packages</a> •
    <a href="#writing-a-plugin">Writing a Plugin</a> •
    <a href="#editor-support">VS Code Extension</a>
  </p>
</div>

---

## Why Aspec?

Most API specifications lock your domain model into a single transport (OpenAPI for REST, Protobuf for gRPC, AsyncAPI for brokers). **Aspec separates semantic meaning from wire protocols:**

1. **Protocol-Agnostic Core (`aspec.prelude`)**: Define data shapes, validation constraints (`@required`, `@length`, `@range`, `@pattern`, `@precision`), pagination (`@paginated`), security (`@authSchemes`, `@auth`), and domain events (`@event`, `@publishes`) once.
2. **Opt-In Protocol Bindings**: Layer HTTP (`@http`, `@httpPath`, `@httpQuery`) or RPC (`@rpc`) traits onto the same model without changing its domain semantics.
3. **Fail-Loud Code Generation**: Generators never silently drop constraints—if a target format cannot represent a constraint, the build fails explicitly.
4. **First-Class Developer Experience**: Built-in Language Server (`aspec-lsp`) with real-time diagnostics, selector-aware trait completion, automatic `use` imports, and a dedicated VS Code extension.

---

## Quick Start

### 1. Initialize a Project

```bash
mkdir my-api && cd my-api
bun init -y
bun add -d @aspec-lang/aspec-cli @aspec-lang/plugin-http @aspec-lang/plugin-openapi
bunx aspec init
```

### 2. Define Your Service (`models/main.aspec`)

```aspec
$edition: "2026"
namespace com.example.users

use aspec.http#basePath
use aspec.http#http
use aspec.http#httpPath
use aspec.http#httpQuery
use aspec.http#httpError

enum UserRole {
    ADMIN = "admin"
    MEMBER = "member"
}

@error(category: "notFound", code: "USER_NOT_FOUND")
@httpError(404)
structure UserNotFound {
    @required
    userId: Uuid
}

structure User {
    @required
    id: Uuid

    @required
    @length(min: 2, max: 100)
    name: String

    @nullable
    role: UserRole
}

@http(method: "get", path: "/users/{userId}")
@tags(["Users"])
operation GetUser {
    input := {
        @required
        @httpPath
        userId: Uuid

        @httpQuery
        includeAudit: Boolean
    }
    output: User
    errors: [UserNotFound]
}

@basePath("/v1")
@authSchemes([{ name: "bearerAuth", type: "bearer" }])
@auth({ schemes: ["bearerAuth"] })
service UserService {
    version: "2026-01-01"
    operations: [GetUser]
}
```

### 3. Configure Generators (`aspec.build.yaml`)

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
    title: "Users Service API"
```

### 4. Validate & Build

```bash
# Validate syntax, references, trait selectors, and constraints
bunx aspec validate

# Generate canonical aspec.model.json + OpenAPI 3.1 specification in build/aspec/
bunx aspec build

# Or watch for live changes
bunx aspec build --watch
```

---

## Architecture Overview

```text
  .aspec files ──▶ @aspec-lang/aspec-model (Parser, Reactive Session, Validator)
                          │
                          ├──▶ @aspec-lang/aspec-lsp   ──▶ VS Code Extension
                          │
                          └──▶ @aspec-lang/aspec-build ──▶ @aspec-lang/aspec-cli
                                      │
                                      ├──▶ @aspec-lang/plugin-http / plugin-rpc
                                      └──▶ @aspec-lang/plugin-openapi (3.1.0 / 3.0.3)
```

---

## Packages

| Package                                                       | Description                                                                                                      |
| :------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------- |
| [`@aspec-lang/aspec-utils`](packages/aspec-utils)             | Structured errors, source locations, and fine-grained reactive signals (`signal`, `computed`, `effect`).         |
| [`@aspec-lang/aspec-model`](packages/aspec-model)             | IDL parser, fault-tolerant editing analyzer, reactive session, built-in prelude, validator, and JSON serializer. |
| [`@aspec-lang/aspec-codegen`](packages/aspec-codegen)         | Target-agnostic code generation framework (`Codegen`, `CodeWriter`, `ServiceClosure`, `NamingConvention`).       |
| [`@aspec-lang/aspec-build`](packages/aspec-build)             | `aspec.build.yaml` loader, dynamic `ModuleHost`, workspace discovery, and build runner.                          |
| [`@aspec-lang/aspec-cli`](packages/aspec-cli)                 | CLI tool (`aspec init`, `aspec validate`, `aspec build --watch`).                                                |
| [`@aspec-lang/aspec-lsp`](packages/aspec-lsp)                 | Language Server Protocol server for `.aspec` and `aspec.build.yaml`.                                             |
| [`@aspec-lang/plugin-http`](packages/aspec-plugin-http)       | HTTP protocol binding traits (`aspec.http`) and `HttpBindingResolver`.                                           |
| [`@aspec-lang/plugin-rpc`](packages/aspec-plugin-rpc)         | RPC protocol binding traits (`aspec.rpc`).                                                                       |
| [`@aspec-lang/plugin-openapi`](packages/aspec-plugin-openapi) | OpenAPI `3.1.0` and `3.0.3` specification generator.                                                             |

---

## Writing a Custom Plugin

Extend `Codegen` from `@aspec-lang/aspec-codegen` and export `definePlugin(...)` from `@aspec-lang/aspec-build`:

```typescript
import { definePlugin } from "@aspec-lang/aspec-build";
import { Codegen, CodeWriter, ServiceClosure, type CodegenContext, type PluginSchema } from "@aspec-lang/aspec-codegen";

interface MyOptions extends Record<string, unknown> {
  readonly output: string;
}

class MyGenerator extends Codegen<MyOptions> {
  public static override readonly id = "my-generator";

  public static override readonly schema: PluginSchema = {
    output: {
      type: "string",
      default: "generated.txt",
      description: "Relative path of the generated file",
    },
  };

  public override generate(ctx: CodegenContext<MyOptions>): void {
    const writer = new CodeWriter();
    for (const service of ctx.services) {
      const closure = ServiceClosure.fromService(service, ctx.session);
      writer.writeLine(`Service: ${service.id.name} (${closure.operations.length} operations)`);
    }
    ctx.emitArtifact(ctx.options.output, writer.toString());
  }
}

export default definePlugin({
  id: "my-plugin",
  codegens: [MyGenerator],
});
```

---

## Editor Support

The official **Aspec Language** extension in [`editors/vscode`](editors/vscode) provides:

- TextMate syntax highlighting for `.aspec` files
- Real-time diagnostics across multi-file workspaces
- Context-aware completion for shapes, members, trait names (respecting `@trait(selector: ...)`), trait arguments, and `aspec.build.yaml` options
- Automatic `use` import insertion
- Go-to-definition (including read-only prelude and plugin definitions) and Markdown hover previews

---

## Development

```bash
# Install dependencies
bun install

# Typecheck all workspace packages
bun run typecheck

# Run the full test suite
bun test

# Build production bundles and TypeScript declarations
bun run build
```

## License

MIT
