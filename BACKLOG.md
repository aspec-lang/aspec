# Aspec Backlog

## v0.1.1 — Patch & Ergonomie (en cours)

- [x] **Parser (`aspec-model`)** : Autoriser les mots-clés contextuels (`metadata`, `errors`, `model`, `version`, `type`, `namespace`, `service`, `operation`, `list`, `map`, `union`, `enum`) comme noms de membres dans `structure` / `union` et clés d'objets.

- [x] **OpenAPI (`plugin-openapi`)** : Ajouter l'option `service` (ou `services`) dans `aspec.build.yaml` pour générer un fichier OpenAPI séparé par service (ex: `openapi.public.json` et `openapi.internal.json`).

- [x] **OpenAPI (`plugin-openapi`)** : Éviter de générer un schéma wrapper `{ contentType, id }` quand une structure de sortie n'a que des `@httpHeader` + un seul champ corps (ex: `CreatedId` avec `@httpBody id: Id` -> réponse `text/plain` directe).

- [xx] **CLI (`aspec-cli`)** : Supporter les dépendances de contrats `.aspec` directement depuis `node_modules` sans devoir ajouter `node_modules/...` à la main dans `sources` de `aspec.build.yaml`.

- [x] **Prelude** : `@entity`, avec validation (au moins un membre `@identifier`, nom unique).

- [x] **`@aspec-lang/plugin-composition`** : `@lookup`, `@referencesEntity`, `@referencesBy`, `@extensible`, `@enriches`, `@expandable`, avec leurs validateurs.

- [x] **`@aspec-lang/aspec-model`** : Ajout de scop (integrated | domain, défaut integrated) au trait event (EventTrait) et bien forcer la validation avec de bonne pratique.

## v0.2.0 — Nouvelles fonctionnalités

- [ ] **`@aspec-lang/plugin-typescript`** : Génération des interfaces TypeScript et d'un client HTTP typé.

- [x+] **LSP (`aspec-lsp`)** : Rename symbol (`F2`), Find All References, et Formatage automatique (`aspec fmt`).

- [x] **`@aspec-lang/plugin-protobuf`** : Génération de schema protobuf

- [ ] **`@aspec-lang/plugin-encore-ts`** : Génération de contract encore.ts

- [ ] **HTTP (`plugin-http` & `plugin-openapi`)** : Ajouter le trait `@filterable` sur les membres d'une structure d'entrée de liste afin de regrouper les champs indexés autorisés dans un objet `{ filter: { ... }, meta: { pageSize, pageToken } }` et rejeter tout filtrage non déclaré.

