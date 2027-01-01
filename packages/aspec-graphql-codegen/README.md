# @aspec-lang/graphql-codegen

GraphQL schema generator (`aspec-graphql`).

```yaml
dependencies:
  - "@aspec-lang/graphql-codegen"
plugins:
  aspec-graphql:
    dialect: "grafbase" # sdl | federation | grafbase
    output: "schema.graphql"
    service: "CatalogService" # optional
```

## Where to change what

| To change                         | File                     |
| :-------------------------------- | :----------------------- |
| Directives of a dialect           | `src/dialect.ts`         |
| Type mapping                      | `src/type.mapper.ts`     |
| Queries, mutations, subscriptions | `src/graphql.codegen.ts` |
| `@enriches`                       | `src/enrichments.ts`     |
| Descriptions, default values      | `src/format.ts`          |
