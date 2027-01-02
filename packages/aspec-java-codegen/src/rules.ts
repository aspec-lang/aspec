import type { Node, Shape } from "@aspec-lang/aspec-model";
import { fail, type JavaContext } from "./context";
import { q, type JavaFile } from "./java-file";
import { FORMAT_TYPES } from "./types";

export interface Rule {
  readonly annotation?: string;
  readonly condition: string;
  readonly message: string;
}

export function rules(
  traitOf: (id: string) => Node | undefined,
  type: string,
  x: string,
  file: JavaFile,
  ctx: JavaContext,
  holder: Shape,
  annotate = true,
): Rule[] {
  const result: Rule[] = [];
  const get = (name: string) => traitOf(`aspec.prelude#${name}`);
  const num = (node: Node | undefined, key: string) => {
    const value = node?.isObjectNode() ? node.getMember(key) : undefined;
    return value?.isNumberNode() ? value.value : undefined;
  };
  // Imports are added only when an annotation is really written.
  const annotation = (name: string, args = "", pkg = "jakarta.validation.constraints") =>
    ctx.jakarta && annotate ? `@${file.use(`${pkg}.${name}`)}${args}` : undefined;
  const unsupported = (trait: string) => fail(`@${trait} is not supported on a ${type} (${holder.id.toString()}).`, holder);

  const length = get("length");
  if (length) {
    const size = type === "String" ? `${x}.length()` : type === "byte[]" ? `${x}.length` : /(List|Map)</.test(type) ? `${x}.size()` : unsupported("length");
    const [min, max] = [num(length, "min"), num(length, "max")];
    const args = [min !== undefined && `min = ${min}`, max !== undefined && `max = ${max}`].filter(Boolean).join(", ");
    const condition = [min !== undefined && `${size} < ${min}`, max !== undefined && `${size} > ${max}`].filter(Boolean).join(" || ");
    if (condition) result.push({ annotation: annotation("Size", `(${args})`), condition, message: "invalid length" });
  }

  const range = get("range");
  if (range) {
    const decimal = type.endsWith("BigDecimal");
    if (!decimal && !["Integer", "Long", "Float", "Double"].includes(type)) unsupported("range");
    const bounds = [
      ["min", "<", "DecimalMin", true],
      ["exclusiveMin", "<=", "DecimalMin", false],
      ["max", ">", "DecimalMax", true],
      ["exclusiveMax", ">=", "DecimalMax", false],
    ] as const;
    for (const [key, operator, name, inclusive] of bounds) {
      const bound = num(range, key);
      if (bound === undefined) continue;
      const condition = decimal
        ? `${x}.compareTo(new ${file.use("java.math.BigDecimal")}(${q(bound)})) ${operator} 0`
        : `${x} ${operator} ${bound}${type === "Long" ? "L" : ""}`;
      // Jakarta does not define bounds for float and double: those are checked in the constructor.
      const exact = !["Float", "Double"].includes(type);
      result.push({
        annotation: exact ? annotation(name, `(value = ${q(bound)}, inclusive = ${inclusive})`) : undefined,
        condition,
        message: `out of range (${key} ${bound})`,
      });
    }
  }

  const pattern = get("pattern");
  if (pattern?.isStringNode()) {
    if (type !== "String") unsupported("pattern");
    // Aspec patterns match anywhere in the value; Jakarta matches the whole value.
    const whole = `[\\s\\S]*(?:${pattern.value})[\\s\\S]*`;
    const annotated = annotation("Pattern", `(regexp = ${q(whole)})`);
    const condition = `!${file.use("java.util.regex.Pattern")}.compile(${q(pattern.value)}).matcher(${x}).find()`;
    result.push({ annotation: annotated, condition, message: "invalid format" });
  }

  const format = get("format");
  if (format?.isStringNode()) {
    if (format.value === "email" && type === "String") {
      result.push({ annotation: annotation("Email"), condition: `!${x}.matches(${q("[^@\\s]+@[^@\\s]+")})`, message: "invalid email" });
    } else if (!FORMAT_TYPES[format.value]?.endsWith(`.${type}`)) {
      fail(`@format("${format.value}") on a ${type} is not supported: use a named type or @pattern (${holder.id.toString()}).`, holder);
    }
  }

  const precision = get("precision");
  if (precision) {
    if (!type.endsWith("BigDecimal")) unsupported("precision");
    const digits = num(precision, "digits")!;
    const scale = num(precision, "scale") ?? 0;
    result.push({
      annotation: annotation("Digits", `(integer = ${digits - scale}, fraction = ${scale})`),
      condition: `${x}.scale() > ${scale} || ${x}.precision() - ${x}.scale() > ${digits - scale}`,
      message: "too many digits",
    });
  }

  if (get("uniqueItems")) {
    result.push({ condition: `new ${file.use("java.util.HashSet")}<>(${x}).size() != ${x}.size()`, message: "duplicate items" });
  }

  return result;
}
