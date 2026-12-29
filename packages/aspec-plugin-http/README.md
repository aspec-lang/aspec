# @aspec-lang/plugin-http

Official HTTP protocol binding traits (`aspec.http`) and operation binding resolver (`HttpBindingResolver`) for **Aspec**.

## Installation

```bash
bun add -d @aspec-lang/plugin-http
```

Enable it in `aspec.build.yaml`:

```yaml
edition: "2026"
sources:
  - models
dependencies:
  - "@aspec-lang/plugin-http"
```

## Available Traits (`aspec.http`)

| Trait                                                  | Target               | Description                                                                          |
| :----------------------------------------------------- | :------------------- | :----------------------------------------------------------------------------------- |
| `@basePath("/v1")`                                     | `service`            | Common URL prefix prepended to all operations of a service.                          |
| `@httpApiKeys([...])`                                  | `service`            | Binds `apiKey` schemes declared in `@authSchemes` to `header`, `query`, or `cookie`. |
| `@http(method: "get", path: "/users/{id}", code: 200)` | `operation`          | Maps an operation to an HTTP method, URI template, and nominal status code.          |
| `@httpPath(name: "...")`                               | `structure > member` | Binds a `@required` input member to a `{placeholder}` in `@http.path`.               |
| `@httpQuery(name: "...")`                              | `structure > member` | Binds an input member to a query string parameter.                                   |
| `@httpHeader(name: "...")`                             | `structure > member` | Binds an input or output member to an HTTP header.                                   |
| `@httpBody`                                            | `structure > member` | Designates a single member as the entire HTTP payload.                               |
| `@httpStatus`                                          | `structure > member` | Binds an output member to the HTTP response status code.                             |
| `@httpError(404)`                                      | `structure`          | Overrides the default HTTP status code derived from `@error(category)`.              |

## Example

```aspec
$edition: "2026"
namespace com.example.users

use aspec.http#basePath
use aspec.http#http
use aspec.http#httpPath
use aspec.http#httpQuery
use aspec.http#httpError

@error(category: "notFound", code: "USER_NOT_FOUND")
@httpError(404)
structure UserNotFound {
    @required
    userId: Uuid
}

structure User {
    @required
    id: Uuid
    @required
    name: String
}

@http(method: "get", path: "/users/{userId}")
operation GetUser {
    input := {
        @required
        @httpPath
        userId: Uuid

        @httpQuery
        includeRoles: Boolean
    }
    output: User
    errors: [UserNotFound]
}

@basePath("/v1")
service UserService {
    version: "2026-01-01"
    operations: [GetUser]
}
```

## Programmatic Usage (`HttpBindingResolver`)

Code generators can resolve HTTP parameters, bodies, headers, and error status codes without duplicating protocol rules:

```typescript
import { HttpBindingResolver } from "@aspec-lang/plugin-http";

const bindings = HttpBindingResolver.resolveService(serviceShape);
for (const op of bindings) {
  console.log(op.method.toUpperCase(), op.fullPath, op.pathParams, op.queryParams, op.inputBody);
}
```

## License

MIT
