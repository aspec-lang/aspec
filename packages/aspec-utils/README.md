# @aspec-lang/aspec-utils

Foundational error primitives, source location types, and lightweight fine-grained reactive signals (`signal`, `computed`, `effect`, `batch`) used across the **Aspec** ecosystem.

## Installation

```bash
bun add @aspec-lang/aspec-utils
```

## Features

- **Structured Error Hierarchy**:
  - `AspecError`: Abstract base error carrying a machine-readable `code`, optional `SourceLocation`, and formatted `toString()`.
  - `AspecErrors`: `AggregateError` wrapper for collecting multiple diagnostics in a single pass.
  - Domain errors: `AspecSyntaxError`, `AspecModelError`, `AspecValidationError`.
- **Source Tracking (`SourceLocation`, `FromSourceLocation`)**: File path, 1-based line/column start and end coordinates.
- **Zero-Dependency Reactive Primitives**: `signal`, `computed`, `effect`, and `batch` powering incremental model updates and lazy `ShapeRef` resolution.

## Quick Start

```typescript
import { AspecValidationError, batch, computed, effect, signal } from "@aspec-lang/aspec-utils";

const count = signal(2);
const doubled = computed(() => count.get() * 2);

const stop = effect(() => {
  console.log("Doubled value:", doubled.get());
});

batch(() => {
  count.set(5);
  count.set(10); // Effect runs once with 20
});

stop();

throw new AspecValidationError("Invalid identifier", {
  code: "INVALID_ID",
  location: { file: "models/user.aspec", line: 12, column: 5 },
});
```

## License

MIT
