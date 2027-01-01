# @aspec-lang/thrift-codegen

Apache Thrift IDL generator (`aspec-thrift`) for `@rpc` services.

```yaml
plugins:
  aspec-thrift:
    output: "catalog.thrift"
    namespaces: { go: "shop" }
```

Every field and enum value needs `@field(number: N)`. Recursive types and streaming are rejected.
Add new operation errors at the end of the list.
