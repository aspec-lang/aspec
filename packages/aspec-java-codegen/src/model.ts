import { EnumShape, type MemberShape, type Node, type Shape, type StructureShape, type UnionShape } from "@aspec-lang/aspec-model";
import { fail, identifier, type JavaContext } from "./context";
import { JavaFile, q } from "./java-file";
import { rules } from "./rules";
import { isValueObject, javaType } from "./types";

const check = (x: string, condition: string, message: string) =>
  `        if (${x} != null && (${condition})) throw new IllegalArgumentException(${q(`${x}: ${message}`)});`;

export function jsonName(member: MemberShape): string {
  const node = member.getTrait("aspec.prelude#field")?.toNode();
  const name = node?.isObjectNode() ? node.getMember("name") : undefined;
  return name?.isStringNode() ? name.value : member.memberName;
}

function javadoc(shape: Shape, indent = ""): string {
  const node = shape.getTrait("aspec.prelude#documentation")?.toNode();
  if (!node?.isStringNode()) return "";
  const text = node.value.replaceAll("*/", "*&#47;").replaceAll("\\u", "\\\\u").split(/\r?\n/);
  return `${indent}/**\n${text.map((l) => `${indent} * ${l}`).join("\n")}\n${indent} */\n`;
}

function defaultValue(node: Node, target: Shape, type: string, file: JavaFile, member: MemberShape): string {
  if (target instanceof EnumShape && node.isStringNode()) return `${type}.fromValue(${q(node.value)})`;
  const raw = node.toJson();
  let value: string | undefined;
  if (type === "String" && node.isStringNode()) value = q(raw);
  if (type === "Boolean" || type === "Integer") value = String(raw);
  if (type === "Long") value = `${raw}L`;
  if (type === "Float") value = `${raw}f`;
  if (type === "Double") value = `${raw}d`;
  if (type.endsWith("BigDecimal")) value = `new ${type}(${q(raw)})`;
  if (value !== undefined) return value;
  if (["string", "integer", "long"].includes(target.type) && (node.isStringNode() || node.isNumberNode()) && type === file.use(type)) {
    const literal = node.isStringNode() ? q(raw) : `${raw}${target.type === "long" ? "L" : ""}`;
    return `new ${type}(${literal})`;
  }
  return fail(`Java cannot express the @default of "${member.id.toString()}".`, member);
}

export function emitRecord(shape: StructureShape, ctx: JavaContext, annotations: (file: JavaFile) => string[] = () => []): void {
  const file = new JavaFile(ctx.packageOf(shape), shape.id.name);
  const components: string[] = [];
  const body: string[] = [];
  const printed: string[] = [];
  let sensitive = false;

  for (const member of shape.members.values()) {
    const name = identifier(member.memberName, member);
    const target = member.target.target!;
    let type = javaType(target, file, ctx, member);
    const valueObject = isValueObject(target, ctx);
    const has = (trait: string) => member.hasTrait(`aspec.prelude#${trait}`);
    const marks: string[] = [];

    if (ctx.spring) {
      const args: string[] = [];
      if (jsonName(member) !== name) args.push(`value = ${q(jsonName(member))}`);
      const access = has("outputOnly") ? "READ_ONLY" : has("inputOnly") ? "WRITE_ONLY" : undefined;
      const property = "com.fasterxml.jackson.annotation.JsonProperty";
      if (access) args.push(`access = ${file.use(property)}.Access.${access}`);
      if (args.length) marks.push(`@${file.use(property)}(${args.join(", ")})`);
      if (has("nullable")) {
        const include = file.use("com.fasterxml.jackson.annotation.JsonInclude");
        marks.push(`@${include}(${include}.Include.ALWAYS)`);
      }
    }

    const fallback = member.getTrait("aspec.prelude#default")?.toNode();
    if (fallback) body.push(`        if (${name} == null) ${name} = ${defaultValue(fallback, target, type, file, member)};`);

    // outputOnly and inputOnly members are absent on one side: they cannot be enforced on a shared record.
    if (has("required") && !has("outputOnly") && !has("inputOnly")) {
      if (ctx.jakarta) marks.push(`@${file.use("jakarta.validation.constraints.NotNull")}`);
      else body.push(`        ${file.use("java.util.Objects")}.requireNonNull(${name}, ${q(name)});`);
    }

    const found = rules((id) => member.getTrait(id)?.toNode() ?? (valueObject ? undefined : target.getTrait(id)?.toNode()), type, name, file, ctx, member);
    if (valueObject && found.length) fail(`Put the constraints of "${member.id.toString()}" on the type "${target.id.name}".`, member);
    for (const rule of found) {
      if (rule.annotation) marks.push(rule.annotation);
      else body.push(check(name, rule.condition, rule.message));
    }

    if (ctx.jakarta && ["structure", "union"].includes(target.type) && target.id.namespace !== "aspec.prelude") {
      marks.push(`@${file.use("jakarta.validation.Valid")}`);
    }
    if (ctx.jakarta && target.type === "list" && target.id.namespace !== "aspec.prelude") {
      type = type.replace("<", `<@${file.use("jakarta.validation.Valid")} `);
    }

    sensitive ||= has("sensitive") || target.hasTrait("aspec.prelude#sensitive");
    printed.push(has("sensitive") || target.hasTrait("aspec.prelude#sensitive") ? `${q(`${name}=***`)}` : `${q(`${name}=`)} + ${name}`);
    components.push(`${javadoc(member, "        ")}        ${marks.map((m) => `${m} `).join("")}${type} ${name}`);
  }

  const head = annotations(file);
  if (ctx.spring) {
    const include = file.use("com.fasterxml.jackson.annotation.JsonInclude");
    head.push(`@${include}(${include}.Include.NON_NULL)`);
  }

  const members: string[] = [];
  if (body.length) members.push(`    public ${shape.id.name} {\n${body.join("\n")}\n    }`);
  if (sensitive) {
    members.push(`    @Override\n    public String toString() {\n        return ${q(`${shape.id.name}[`)} + ${printed.join(' + ", " + ')} + "]";\n    }`);
  }

  const annotationsText = head.map((a) => `${a}\n`).join("");
  ctx.emit(file, `${javadoc(shape)}${annotationsText}public record ${shape.id.name}(\n${components.join(",\n")}) {\n${members.join("\n\n")}\n}`);
}

export function emitEnum(shape: EnumShape, ctx: JavaContext): void {
  const file = new JavaFile(ctx.packageOf(shape), shape.id.name);
  const name = shape.id.name;
  const json = (annotation: string) => (ctx.spring ? `    @${file.use(`com.fasterxml.jackson.annotation.${annotation}`)}\n` : "");
  const entries = [...shape.entries.values()].map((e) => `    ${identifier(e.name, shape)}(${q(e.value)})`).join(",\n");

  ctx.emit(
    file,
    `${javadoc(shape)}public enum ${name} {
${entries};

    private final String value;

    ${name}(String value) {
        this.value = value;
    }

${json("JsonValue")}    public String value() {
        return value;
    }

${json("JsonCreator")}    public static ${name} fromValue(String value) {
        for (${name} candidate : values()) {
            if (candidate.value.equals(value)) return candidate;
        }
        throw new IllegalArgumentException("Unknown ${name}: " + value);
    }
}`,
  );
}

export function emitUnion(shape: UnionShape, ctx: JavaContext): void {
  const file = new JavaFile(ctx.packageOf(shape), shape.id.name);
  const name = shape.id.name;
  const variants = [...shape.members.values()].map((member) => ({
    wire: jsonName(member),
    record: identifier(member.memberName.charAt(0).toUpperCase() + member.memberName.slice(1), member),
    type: javaType(member.target.target, file, ctx, member),
  }));
  const annotation = (a: string) => file.use(`com.fasterxml.jackson.annotation.${a}`);

  let head = "";
  if (ctx.spring) {
    const info = annotation("JsonTypeInfo");
    const subtypes = annotation("JsonSubTypes");
    const types = variants.map((v) => `    @${subtypes}.Type(value = ${name}.${v.record}.class, name = ${q(v.wire)})`).join(",\n");
    head = `@${info}(use = ${info}.Id.NAME, include = ${info}.As.WRAPPER_OBJECT)\n@${subtypes}({\n${types}\n})\n`;
  }

  const records = variants.map((v) => {
    if (!ctx.spring) return `    record ${v.record}(${v.type} value) implements ${name} {}`;
    const creator = annotation("JsonCreator");
    return `    record ${v.record}(@${annotation("JsonValue")} ${v.type} value) implements ${name} {
        @${creator}(mode = ${creator}.Mode.DELEGATING)
        static ${v.record} of(${v.type} value) {
            return new ${v.record}(value);
        }
    }`;
  });

  ctx.emit(file, `${javadoc(shape)}${head}public sealed interface ${name} {\n${records.join("\n\n")}\n}`);
}

export function emitValueObject(shape: Shape, ctx: JavaContext): void {
  const file = new JavaFile(ctx.packageOf(shape), shape.id.name);
  const name = shape.id.name;
  const type = shape.type === "string" ? "String" : shape.type === "long" ? "Long" : "Integer";
  // Value objects check themselves: no Jakarta annotation, only constructor code.
  const checks = rules((id) => shape.getTrait(id)?.toNode(), type, "value", file, ctx, shape).map((r) => check("value", r.condition, r.message));
  // Rules may have added Jakarta imports that a value object does not use; they are harmless.

  let jsonValue = "";
  let factory = "";
  if (ctx.spring) {
    const creator = file.use("com.fasterxml.jackson.annotation.JsonCreator");
    jsonValue = `@${file.use("com.fasterxml.jackson.annotation.JsonValue")} `;
    factory = `\n\n    @${creator}(mode = ${creator}.Mode.DELEGATING)\n    public static ${name} of(${type} value) {\n        return new ${name}(value);\n    }`;
  }

  ctx.emit(
    file,
    `${javadoc(shape)}public record ${name}(${jsonValue}${type} value) {
    public ${name} {
        ${file.use("java.util.Objects")}.requireNonNull(value, "value");
${checks.join("\n")}
    }${factory}
}`,
  );
}
