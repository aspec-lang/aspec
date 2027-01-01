<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/_static/aspec-dark.svg">
    <img alt="Aspec Logo" src="docs/_static/aspec-light.svg" width="96" height="96">
  </picture>

  <h1>Aspec</h1>
  <p><strong>Write your API contract once. Generate OpenAPI and Protobuf from it.</strong></p>
  <p><a href="https://aspec-lang.github.io">Documentation</a> • <a href="#quick-start">Quick Start</a></p>
</div>

---

## Why Aspec?

OpenAPI is verbose to write by hand. Protobuf makes you repeat yourself.
Smithy has the right ideas, but comes with a Java toolchain.
Aspec is a small contract-first language that runs on [Bun](https://bun.sh).

- **One model, several outputs.** HTTP and RPC are opt-in traits.
- **Constraints live in the model.** `@required`, `@length`, `@range`, `@pattern` and more.
- **No repetition.** Reuse a member from another structure with `Product$id`.
- **Editor support.** Diagnostics, completion, go-to-definition and formatting in VS Code.

## Quick Start

### 1. Create a project

```bash
mkdir my-api && cd my-api
bun init -y
bun add -d @aspec-lang/aspec-cli @aspec-lang/plugin-http @aspec-lang/plugin-openapi @aspec-lang/plugin-rpc @aspec-lang/aspec-plugin-protobuf
bunx aspec init
```

### 2. Write your contract (`models/main.aspec`)

```aspec
$edition: "2026"
namespace shop.catalog

use aspec.http#http
use aspec.http#httpPath
use aspec.rpc#rpc

structure Product {
    @required
    @field(number: 1)
    id: Uuid

    @required
    @field(number: 2)
    @length(min: 2, max: 120)
    title: String
}

@error(category: "notFound", code: "PRODUCT_NOT_FOUND")
structure ProductNotFound {
    @field(number: 1)
    id: Product$id
}

@rpc
@http(method: "get", path: "/products/{id}")
operation GetProduct {
    input := {
        @httpPath
        id: Product$id
    }
    output: Product
    errors: [ProductNotFound]
}

@rpc
service CatalogService {
    version: "2026-01-01"
    operations: [GetProduct]
}
```

### 3. Configure the generators (`aspec.build.yaml`)

```yaml
edition: "2026"
sources:
  - models
dependencies:
  - "@aspec-lang/plugin-http"
  - "@aspec-lang/plugin-openapi"
  - "@aspec-lang/plugin-rpc"
  - "@aspec-lang/aspec-plugin-protobuf"
plugins:
  aspec-openapi:
    output: "openapi.json"
  aspec-protobuf:
    output: "catalog.proto"
```

### 4. Build

```bash
bunx aspec build
```

You get `aspec.model.json`, `openapi.json` and `catalog.proto` in `build/aspec/`.

## Commands

| Command             | Description                     |
| :------------------ | :------------------------------ |
| `aspec init`        | Create a new project            |
| `aspec validate`    | Check all models                |
| `aspec build`       | Generate the artifacts          |
| `aspec build -w`    | Rebuild on every change         |
| `aspec fmt`         | Format all `.aspec` files       |
| `aspec fmt --check` | Fail if a file is not formatted |

## Packages

| Package                             | Description                      |
| :---------------------------------- | :------------------------------- |
| `@aspec-lang/aspec-cli`             | Command line tool                |
| `@aspec-lang/aspec-model`           | Parser, validator and formatter  |
| `@aspec-lang/aspec-build`           | Configuration, plugins and build |
| `@aspec-lang/aspec-codegen`         | Toolkit to write generators      |
| `@aspec-lang/aspec-lsp`             | Language server                  |
| `@aspec-lang/aspec-utils`           | Shared utilities                 |
| `@aspec-lang/plugin-http`           | HTTP traits                      |
| `@aspec-lang/plugin-rpc`            | RPC traits                       |
| `@aspec-lang/plugin-openapi`        | OpenAPI 3.1 and 3.0 generator    |
| `@aspec-lang/aspec-plugin-protobuf` | Protobuf generator               |
| `@aspec-lang/composition-traits`    | Cross-domain composition traits  |
| `@aspec-lang/graphql-codegen`       | Graphql Generator                |
| `@aspec-lang/thrift-codegen`        | Thrift Generator                 |

## VS Code Extension

```bash
cd editors/vscode
bun install
bun run package:test
```

## Development

```bash
bun install
bun run typecheck
bun run build
bun run test
```

## License

MIT
