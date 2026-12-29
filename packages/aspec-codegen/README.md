# @aspec-lang/aspec-codegen

Target-agnostic code generation framework for **Aspec** plugins (`Codegen`, `CodeWriter`, `ServiceClosure`, `NamingConvention`, `DirectedCodegen`, and declarative `PluginSchema` option validation).

## Installation

```bash
bun add @aspec-lang/aspec-codegen
```

## Features

- **`Codegen<TOptions>` Base Class**: Contract for building custom code generators with static `id` and declarative `schema` (`PluginSchema`) validated automatically from `aspec.build.yaml`.
- **`ServiceClosure`**: Extracts the transitive subgraph of shapes reachable from a `ServiceShape`, topologically sorted in dependency order with cycle detection (`isRecursive`).
- **`DirectedCodegen` & `runDirectedCodegen`**: Visitor-style dispatcher over `ServiceClosure` (`generateSimpleShape`, `generateEnum`, `generateStructure`, `generateOperation`, `generateService`, etc.).
- **`CodeWriter`**: Indentation-aware source code buffer with automatic import deduplication (`addImport`, `openBlock`, `closeBlock`).
- **`NamingConvention`**: Identifier formatting (`toPascalCase`, `toCamelCase`, `toSnakeCase`, `toScreamingSnakeCase`, `toKebabCase`) and reserved-word escaping.

## Creating a Custom Codegen

```typescript
import { Codegen, CodeWriter, NamingConvention, ServiceClosure, type CodegenContext, type PluginSchema } from "@aspec-lang/aspec-codegen";

interface TsOptions extends Record<string, unknown> {
  readonly output: string;
}

export class TypeScriptModelsCodegen extends Codegen<TsOptions> {
  public static override readonly id = "aspec-ts-models";

  public static override readonly schema: PluginSchema = {
    output: {
      type: "string",
      default: "models.ts",
      description: "Output TypeScript file path",
    },
  };

  public override generate(ctx: CodegenContext<TsOptions>): void {
    const writer = new CodeWriter();

    for (const service of ctx.services) {
      const closure = ServiceClosure.fromService(service, ctx.session);

      for (const struct of closure.structures) {
        writer.openBlock(`export interface ${NamingConvention.toPascalCase(struct.id.name)}`);
        for (const member of struct.members.values()) {
          writer.writeLine(`${member.memberName}?: unknown;`);
        }
        writer.closeBlock();
        writer.writeLine();
      }
    }

    ctx.emitArtifact(ctx.options.output, writer.toString());
  }
}
```

## License

MIT
