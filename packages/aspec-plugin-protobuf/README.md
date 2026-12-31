# @aspec-lang/aspec-plugin-protobuf

Official **Protocol Buffers (`proto3`)** generator (`aspec-protobuf`) for **Aspec** services marked with `@rpc`.

## Installation

```bash
bun add -d @aspec-lang/plugin-rpc @aspec-lang/aspec-plugin-protobuf
```

## Configuration (`aspec.build.yaml`)

```yaml
edition: "2026"
sources:
  - models
dependencies:
  - "@aspec-lang/plugin-rpc"
  - "@aspec-lang/aspec-plugin-protobuf"
plugins:
  aspec-protobuf:
    output: "service.proto"
    goPackage: "https://github.com"
    javaMultipleFiles: true
```

## Features

- Strict fail-loud enforcement of `@field(number: N)` on every `structure`, `union`, and `enum` member reachable from `@rpc` services.
- Emits `reserved` declarations from `@reserved(numbers, names)`.
- Supports `oneof` from `union`, `repeated` from `list`, `map<K, V>` from `map`, `optional` fields, and `stream` RPCs from `@streaming`.
- Automatically imports Well-Known Types (`google/protobuf/timestamp.proto`, `duration.proto`, `empty.proto`, `struct.proto`).

## License

MIT
