import type { ListShape, MapShape, Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError } from "@aspec-lang/aspec-utils";

const KEYWORDS = new Set(
  (
    "include cpp_include namespace typedef enum struct union exception service extends required optional oneway void throws " +
    "const bool byte i8 i16 i32 i64 double string binary uuid list set map senum slist async"
  ).split(" "),
);

export function fail(message: string, shape: Shape): never {
  throw new AspecValidationError(message, { code: "THRIFT_UNSUPPORTED", location: shape.source });
}

export function safeName(name: string, shape: Shape): string {
  if (KEYWORDS.has(name)) fail(`"${name}" is a reserved Thrift word (${shape.id.toString()}).`, shape);
  return name;
}

/** Thrift type of a shape. `holder` is the member that points to it. */
export function thriftType(shape: Shape | undefined, holder: Shape): string {
  if (!shape) return fail(`Unresolved type on "${holder.id.toString()}".`, holder);
  if (shape.id.toString() === "aspec.prelude#StringList") return "list<string>";
  if (shape.id.toString() === "aspec.prelude#StringMap") return "map<string, string>";

  switch (shape.type) {
    case "string":
    case "document":
      return "string";
    case "integer":
      return "i32";
    case "long":
      return "i64";
    case "float":
    case "double":
      return "double";
    case "boolean":
      return "bool";
    case "blob":
      return "binary";
    case "timestamp": {
      const format = (holder.getTrait("aspec.prelude#timestampFormat") ?? shape.getTrait("aspec.prelude#timestampFormat"))?.toNode();
      return format?.isStringNode() && format.value.startsWith("epoch") ? "i64" : "string";
    }
    case "list": {
      const item = (shape as ListShape).member;
      return `list<${thriftType(item.target.target, item)}>`;
    }
    case "map": {
      const { key, value } = shape as MapShape;
      return `map<${thriftType(key.target.target, key)}, ${thriftType(value.target.target, value)}>`;
    }
    case "enum":
    case "structure":
    case "union":
      return safeName(shape.id.name, shape);
    default:
      return fail(`"${shape.id.toString()}" has no Thrift type.`, shape);
  }
}
