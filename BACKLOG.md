# Aspec Backlog

## v0.2.1 — Correctifs urgents

- [x] **`@aspec-lang/composition-traits`** : Supprimer le `@trait(selector: "structure > member")` dupliqué sur `expandable` dans `resources/composition.aspec` et vérifier le chargement du module.
- [x] **`@aspec-lang/aspec-build`** : Afficher la cause exacte (`err.message`) dans `AspecPluginLoadError` lorsque l'import d'un plugin échoue.

## v0.3.0 — Extensions & Génération applicative

- [x] **OpenAPI (`plugin-http` & `plugin-openapi`)** : Supporter les extensions personnalisées `x-*` (`@httpExtensions`) sur `service`, `operation`, `structure` et `member`, et émettre `x-entity` / `x-lookup` / `x-expandable` + query param `expand` depuis `@aspec-lang/composition-traits`.
- [x] **Protobuf (`plugin-rpc` & `aspec-plugin-protobuf`)** : Supporter les options Protobuf arbitraires (`@protoOptions`) et l'option opt-in `googleApiHttp: true` (génération de `option (google.api.http)` depuis `@http`).
- [x] **HTTP (`plugin-http` & `plugin-openapi`)** : Ajouter le trait `@filterable` sur les membres d'une structure d'entrée de liste afin de regrouper les champs indexés autorisés dans un objet `{ filter: { ... }, meta: { pageSize, pageToken } }` et rejeter tout filtrage non déclaré.
- [ ] **`@aspec-lang/typescript-codegen`** : Génération des interfaces TypeScript et d'un client HTTP typé.
- [ ] **`@aspec-lang/encore-ts-codegen`** : Génération de contrats Encore.ts.

## v0.4.0 — GraphQL & Gouvernance

- [x] **`@aspec-lang/graphql-codegen`** : Génération de schéma GraphQL SDL (`dialect: "sdl" | "federation" | "grafbase"`) depuis `prelude` + `composition-traits` (`@key`, `@lookup`, `extend type`).
- [ ] **CLI (`aspec-cli`)** : Commande `aspec breaking` (détection de breaking changes entre deux versions d'un modèle : champs supprimés sans `@reserved`, changement de type, suppression d'enum).
- [ ] **LSP (`aspec-lsp`)** : Rename symbol (`F2`) et Find All References.
