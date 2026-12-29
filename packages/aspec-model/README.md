# @aspec-lang/aspec-model

Core parser, semantic model, reactive session, and validation engine for the **Aspec** Interface Definition Language (IDL).

## Features

- **IDL Parser (`parseAspec`)**: Parses `.aspec` source files into a typed AST with exact `SourceLocation` tracking.
- **Fault-Tolerant Editing Analyzer (`analyzeDocument`)**: Tokenizes and analyzes incomplete `.aspec` files for IDEs, linters, and formatters.
- **Reactive Multi-File Graph (`ModelSession`)**: Incrementally updates shapes, resolves hierarchical imports (`namespace`, `use`, `aspec.prelude`), and notifies subscribers (`onShapeUpdated`) only for affected shapes.
- **Extensible Trait System (`Trait`, `TraitRegistry`)**: Supports strongly-typed plugin traits with shape-level (`validateShape`) and value-level (`validateValue`) validation hooks.
- **Built-in Semantic Validation (`ModelValidator`)**: Validates `$edition` controls, reserved namespaces, `metadata` consistency, `use` imports, shape and member invariants, `apply` statements, and all built-in prelude constraints (`@required`, `@default`, `@length`, `@range`, `@precision`, `@pattern`, `@uniqueItems`, `@references`, `@paginated`, `@field`, `@reserved`).
- **Canonical Serialization (`serializeModel`)**: Exports resolved models to deterministic `aspec.model.json`.

## Installation

```bash
bun add @aspec-lang/aspec-model
```

## Quick Start

```typescript
import { ModelSession, ModelValidator, Prelude, serializeModel } from "@aspec-lang/aspec-model";

// 1. Create a session and load the locked built-in prelude
const session = new ModelSession(undefined, { minimalPrelude: false });
session.addSource(Prelude.text, Prelude.uri, {
  readonly: true,
  content: Prelude.text,
});

// 2. Add one or more .aspec model files
session.addSource(
  `
  \$edition: "2026"
  namespace com.example.users

  structure User {
      @required
      id: Uuid

      @required
      @length(min: 2, max: 100)
      name: String
  }

  operation GetUser {
      input := {
          @required
          id: Uuid
      }
      output: User
  }

  service UserService {
      version: "2026-01-01"
      operations: [GetUser]
  }
  `,
  "users.aspec",
);

// 3. Validate the entire model (throws AspecErrors if invalid)
const validator = new ModelValidator();
validator.assertValid(session);

// 4. Inspect shapes or serialize to JSON
const userShape = session.getShape("com.example.users#User");
const json = serializeModel(session, { edition: "2026" });
```

## Custom Typed Traits

Plugins can register strongly-typed `Trait` subclasses on `session.traitRegistry` to parse trait arguments and enforce custom domain rules:

```typescript
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { ObjectNode, ShapeId, Trait, type Node, type Shape } from "@aspec-lang/aspec-model";

export class RateLimitTrait extends Trait {
  public static readonly id = ShapeId.from("com.example.api#rateLimit");
  public readonly id = RateLimitTrait.id;

  public constructor(
    public readonly requests: number,
    source: SourceLocation,
  ) {
    super(source);
  }

  public static fromNode(node: Node, source: SourceLocation): RateLimitTrait {
    const requests = node.expectObjectNode().getMember("requests")?.expectNumberNode().value ?? 0;
    return new RateLimitTrait(requests, source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (this.requests <= 0) {
      throw new AspecValidationError(`@rateLimit.requests must be > 0 on "\${target.id.toString()}".`, {
        code: "INVALID_RATE_LIMIT",
        location: this.source,
      });
    }
  }
}

session.traitRegistry.register(RateLimitTrait);
```

## Main Exports

| Module         | Key Exports                                                                                                                                                                                                                                                                     |
| :------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Parser**     | `parseAspec`, `analyzeDocument`, `tokenizeForEditing`, `ParsedModelFile`, `ParsedShape`                                                                                                                                                                                         |
| **Model**      | `ModelSession`, `Prelude`, `ShapeResolver`, `ShapeFactory`, `serializeModel`                                                                                                                                                                                                    |
| **Shapes**     | `ShapeId`, `ShapeRef`, `Shape`, `SimpleShape`, `MemberShape`, `StructureShape`, `UnionShape`, `ListShape`, `MapShape`, `EnumShape`, `OperationShape`, `ServiceShape`                                                                                                            |
| **Nodes**      | `Node`, `ObjectNode`, `ArrayNode`, `StringNode`, `NumberNode`, `BooleanNode`, `NullNode`                                                                                                                                                                                        |
| **Traits**     | `Trait`, `DynamicTrait`, `TraitRegistry`, `MetaTrait`, `RequiredTrait`, `DefaultTrait`, `LengthTrait`, `RangeTrait`, `PrecisionTrait`, `PatternTrait`, `UniqueItemsTrait`, `PrivateTrait`, `ReferenceTrait`, `ReferencesTrait`, `PaginatedTrait`, `FieldTrait`, `ReservedTrait` |
| **Validation** | `ModelValidator`, `TraitValidator`, `TraitValueValidator`, `TraitSelector`, `ShapeVisibility`                                                                                                                                                                                   |

## License

MIT
