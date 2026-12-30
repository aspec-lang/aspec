# @aspec-lang/composition-traits

Cross-service composition, entity lookup, and schema enrichment traits (`aspec.composition`) for **Aspec**.

## Installation

```bash
bun add -d @aspec-lang/composition-traits
```

Enable it in `aspec.build.yaml`:

```yaml
edition: "2026"
sources:
  - models
dependencies:
  - "@aspec-lang/composition-traits"
```

## Available Traits (`aspec.composition`)

| Trait                                  | Target               | Description                                                            |
| :------------------------------------- | :------------------- | :--------------------------------------------------------------------- |
| `@lookup("catalog.product")`           | `operation`          | Designates the unique batch lookup operation for an entity.            |
| `@referencesEntity("catalog.product")` | `structure > member` | Marks a member holding an entity ID (or list of IDs).                  |
| `@referencesBy("entityType")`          | `structure > member` | Points to a sibling member carrying the target entity name at runtime. |
| `@extensible`                          | `structure`          | Marks a structure as open for cross-domain enrichment.                 |
| `@enriches("catalog.product")`         | `structure`          | Adds optional fields to an `@extensible` entity structure.             |
| `@expandable` / `@expandable("alias")` | `structure > member` | Allows clients to request relation expansion (`expand=<alias>`).       |

## License

MIT
