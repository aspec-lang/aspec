# @aspec-lang/plugin-rpc

Official RPC protocol binding traits (`aspec.rpc`) for **Aspec**.

## Installation

```bash
bun add -d @aspec-lang/plugin-rpc
```

Enable it in `aspec.build.yaml`:

```yaml
edition: "2026"
sources:
  - models
dependencies:
  - "@aspec-lang/plugin-rpc"
```

## Available Traits (`aspec.rpc`)

| Trait               | Target                 | Description                                                                     |
| :------------------ | :--------------------- | :------------------------------------------------------------------------------ |
| `@rpc(name: "...")` | `service`, `operation` | Exposes a service or operation over RPC with an optional remote procedure name. |

## Example

```aspec
\$edition: "2026"
namespace com.example.payments

use aspec.rpc#rpc

structure ChargeInput {
    @required
    @field(number: 1)
    amount: Decimal

    @required
    @field(number: 2)
    currency: String
}

structure ChargeOutput {
    @required
    @field(number: 1)
    transactionId: Uuid
}

@rpc
operation Charge {
    input: ChargeInput
    output: ChargeOutput
}

@rpc
service PaymentService {
    version: "2026-01-01"
    operations: [Charge]
}
```

## License

MIT
