# @aspec-lang/plugin-openapi

Official **OpenAPI 3.1.0** and **3.0.3** specification generator for **Aspec** (`aspec-openapi`).

## Installation

```bash
bun add -d @aspec-lang/plugin-http @aspec-lang/plugin-openapi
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
    title: "My Service API"
    serverUrl: "https://example.com"
```

## Options (`PluginSchema`)

| Option      | Type                 | Default                  | Description                                                                                       |
| :---------- | :------------------- | :----------------------- | :------------------------------------------------------------------------------------------------ |
| `version`   | `"3.1.0" \| "3.0.3"` | `"3.1.0"`                | Target OpenAPI specification dialect (`type: ["...", "null"]` in 3.1 vs `nullable: true` in 3.0). |
| `output`    | `string`             | `"openapi.json"`         | Output file path relative to the build output directory (`build/aspec`).                          |
| `title`     | `string`             | Service `@title` or name | Custom API title emitted in `info.title`.                                                         |
| `serverUrl` | `string`             | —                        | Optional base server URL added to `servers[]`.                                                    |

## Supported Features

- Full translation of `@http`, `@basePath`, `@httpPath`, `@httpQuery`, `@httpHeader`, `@httpBody`, and `@httpError`.
- Built-in constraint mapping (`@required`, `@nullable`, `@default`, `@length`, `@range`, `@pattern`, `@format`, `@uniqueItems`, `@outputOnly`, `@inputOnly`, `@sensitive`, `@deprecated`).
- Security schemes and requirements from `@authSchemes`, `@httpApiKeys`, `@auth`, and `@public`.

## License

MIT
