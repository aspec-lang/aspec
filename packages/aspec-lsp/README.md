# @aspec-lang/aspec-lsp

Language Server Protocol (`aspec-lsp`) implementation providing real-time diagnostics, context-aware completion, auto-imports, hover documentation, and go-to-definition for `.aspec` and `aspec.build.yaml` files.

## Installation

```bash
bun add -d @aspec-lang/aspec-lsp
```

## Capabilities

- **Incremental Diagnostics**: Live syntax, reference, trait selector, and constraint validation across multi-file workspaces.
- **Smart Auto-Completion**: Context-sensitive completions for shapes, members, trait names (filtered by `@trait(selector: ...)` and `@private`), trait arguments, and `aspec.build.yaml` plugin options.
- **Automatic `use` Insertion**: Selecting a symbol from another namespace automatically inserts the matching `use` statement at the top of the file.
- **Navigation & Hover**: Go-to-definition (including read-only prelude and plugin `.aspec` files via `aspec-readonly://`) and Markdown type previews on hover.

## Starting the Server

```bash
bunx aspec-lsp --stdio
```

## License

MIT
