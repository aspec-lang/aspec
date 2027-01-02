import type { ListShape, MapShape, Shape } from "@aspec-lang/aspec-model";
import { fail, type JavaContext } from "./context";
import type { JavaFile } from "./java-file";

export const FORMAT_TYPES: Record<string, string> = {
  uuid: "java.util.UUID",
  decimal: "java.math.BigDecimal",
  uri: "java.net.URI",
  date: "java.time.LocalDate",
  duration: "java.time.Duration",
};

function formatType(shape: Shape): string | undefined {
  const node = shape.getTrait("aspec.prelude#format")?.toNode();
  return shape.type === "string" && node?.isStringNode() ? FORMAT_TYPES[node.value] : undefined;
}

export function isValueObject(shape: Shape, ctx: JavaContext): boolean {
  if (!ctx.valueObjects || shape.id.namespace === "aspec.prelude" || formatType(shape)) return false;
  if (!["string", "integer", "long"].includes(shape.type)) return false;
  return ["length", "range", "pattern", "format"].some((t) => shape.hasTrait(`aspec.prelude#${t}`));
}

export function javaType(shape: Shape | undefined, file: JavaFile, ctx: JavaContext, holder: Shape): string {
  if (!shape) return fail(`Unresolved type on "${holder.id.toString()}".`, holder);
  const id = shape.id.toString();
  if (id === "aspec.prelude#StringList") return `${file.use("java.util.List")}<String>`;
  if (id === "aspec.prelude#StringMap") return `${file.use("java.util.Map")}<String, String>`;

  const formatted = formatType(shape);
  if (formatted) return file.use(formatted);
  if (isValueObject(shape, ctx)) return file.use(ctx.fqcn(shape));

  switch (shape.type) {
    case "string":
      return "String";
    case "integer":
      return "Integer";
    case "long":
      return "Long";
    case "float":
      return "Float";
    case "double":
      return "Double";
    case "boolean":
      return "Boolean";
    case "timestamp":
      return file.use("java.time.Instant");
    case "blob":
      return "byte[]";
    case "document":
      return ctx.spring ? file.use("tools.jackson.databind.JsonNode") : "Object";
    case "list": {
      const item = (shape as ListShape).member;
      return `${file.use("java.util.List")}<${javaType(item.target.target, file, ctx, item)}>`;
    }
    case "map": {
      const { key, value } = shape as MapShape;
      return `${file.use("java.util.Map")}<${javaType(key.target.target, file, ctx, key)}, ${javaType(value.target.target, file, ctx, value)}>`;
    }
    case "enum":
    case "structure":
    case "union":
      return file.use(ctx.fqcn(shape));
    default:
      return fail(`"${id}" has no Java type.`, shape);
  }
}
