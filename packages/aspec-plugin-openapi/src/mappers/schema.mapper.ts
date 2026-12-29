import {
    EnumShape,
    LengthTrait,
    ListShape,
    MapShape,
    PatternTrait,
    Prelude,
    RangeTrait,
    RequiredTrait,
    StructureShape,
    UnionShape,
    UniqueItemsTrait,
    type MemberShape,
    type Shape,
} from "@aspec-lang/aspec-model";
import type { OpenApiDialect } from "../dialect";

const STRING_FORMAT_MAP: Record<string, string> = {
  uuid: "uuid",
  email: "email",
  uri: "uri",
  hostname: "hostname",
  ipv4: "ipv4",
  ipv6: "ipv6",
  phone: "phone",
  date: "date",
  time: "time",
  duration: "duration",
  decimal: "decimal",
};

export class OpenApiSchemaMapper {
  private readonly $dialect: OpenApiDialect;
  private readonly $schemas = new Map<string, Record<string, unknown>>();
  private readonly $schemaNames = new Map<string, string>();

  public constructor(dialect: OpenApiDialect) {
    this.$dialect = dialect;
  }

  public get schemas(): ReadonlyMap<string, Record<string, unknown>> {
    return this.$schemas;
  }

  public getSchemaName(shape: Shape): string {
    const id = shape.id.toString();
    const existing = this.$schemaNames.get(id);
    if (existing) return existing;

    let candidate = shape.id.name;
    const usedNames = new Set(this.$schemaNames.values());
    if (usedNames.has(candidate)) {
      const nsPrefix = shape.id.namespace
        .split(".")
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join("");
      candidate = `${nsPrefix}${shape.id.name}`;
    }

    this.$schemaNames.set(id, candidate);
    return candidate;
  }

  public refOrInline(shape: Shape | undefined): Record<string, unknown> {
    if (!shape) return {};

    // Types primitifs natifs du prélude -> inline direct
    if (shape.id.namespace === Prelude.namespace && !this.isNamedPreludeType(shape)) {
      return this.mapPrimitive(shape);
    }

    const name = this.getSchemaName(shape);
    if (!this.$schemas.has(name)) {
      // Pré-réserver pour casser les cycles récursifs
      this.$schemas.set(name, {});
      this.$schemas.set(name, this.buildShapeSchema(shape));
    }

    return { $ref: `#/components/schemas/${name}` };
  }

  public registerComponent(shape: Shape): void {
    if (shape.id.namespace === Prelude.namespace) return;
    this.refOrInline(shape);
  }

  public buildObjectFromMembers(members: readonly MemberShape[]): Record<string, unknown> {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const member of members) {
      properties[member.memberName] = this.mapMember(member);
      if (member.hasTrait(RequiredTrait)) {
        required.push(member.memberName);
      }
    }

    return {
      type: "object",
      properties,
      ...(required.length > 0 ? { required } : {}),
    };
  }

  public mapMember(member: MemberShape): Record<string, unknown> {
    const target = member.target.target;
    let schema = this.refOrInline(target);

    // Si on ajoute des annotations propres au membre sur un `$ref`, l'envelopper proprement
    const overrides: Record<string, unknown> = {};
    this.applyAnnotations(member, overrides);
    this.applyConstraints(member, overrides);

    if (Object.keys(overrides).length > 0) {
      if ("$ref" in schema) {
        schema = { allOf: [schema], ...overrides };
      } else {
        schema = { ...schema, ...overrides };
      }
    }

    if (member.hasTrait(Prelude.id("nullable"))) {
      schema = this.$dialect.makeNullable(schema);
    }

    return schema;
  }

  private isNamedPreludeType(shape: Shape): boolean {
    return ["Decimal", "Uuid", "Email", "Uri", "Date", "Duration", "Unit", "StringList", "StringMap"].includes(shape.id.name);
  }

  private mapPrimitive(shape: Shape): Record<string, unknown> {
    switch (shape.type) {
      case "string":
        return { type: "string" };
      case "integer":
        return { type: "integer", format: "int32" };
      case "long":
        return { type: "integer", format: "int64" };
      case "float":
        return { type: "number", format: "float" };
      case "double":
        return { type: "number", format: "double" };
      case "boolean":
        return { type: "boolean" };
      case "timestamp":
        return { type: "string", format: "date-time" };
      case "blob":
        return this.$dialect.blobSchema();
      case "document":
        return {};
      default:
        return {};
    }
  }

  private buildShapeSchema(shape: Shape): Record<string, unknown> {
    let schema: Record<string, unknown>;

    if (shape instanceof StructureShape) {
      schema = this.buildObjectFromMembers([...shape.members.values()]);
    } else if (shape instanceof UnionShape) {
      const variants = [...shape.members.values()].map((m) => ({
        type: "object",
        properties: { [m.memberName]: this.mapMember(m) },
        required: [m.memberName],
      }));
      schema = { oneOf: variants };
    } else if (shape instanceof EnumShape) {
      const values = [...shape.entries.values()].map((e) => e.value);
      schema = { type: "string", enum: values };
    } else if (shape instanceof ListShape) {
      const itemSchema = shape.hasMember("member") ? this.mapMember(shape.member) : {};
      schema = { type: "array", items: itemSchema };
    } else if (shape instanceof MapShape) {
      const valueSchema = shape.hasMember("value") ? this.mapMember(shape.value) : {};
      schema = { type: "object", additionalProperties: valueSchema };
    } else {
      schema = this.mapPrimitive(shape);
    }

    this.applyAnnotations(shape, schema);
    this.applyConstraints(shape, schema);
    return schema;
  }

  private applyAnnotations(shape: Shape, target: Record<string, unknown>): void {
    const doc = shape.getTrait(Prelude.id("documentation"))?.toNode();
    if (doc?.isStringNode()) target.description = doc.value;

    const title = shape.getTrait(Prelude.id("title"))?.toNode();
    if (title?.isStringNode()) target.title = title.value;

    if (shape.hasTrait(Prelude.id("deprecated"))) target.deprecated = true;
    if (shape.hasTrait(Prelude.id("outputOnly"))) target.readOnly = true;
    if (shape.hasTrait(Prelude.id("inputOnly"))) target.writeOnly = true;
    if (shape.hasTrait(Prelude.id("sensitive"))) target.format = "password";

    const def = shape.getTrait(Prelude.id("default"))?.toNode();
    if (def !== undefined) target.default = def.toJson();

    const media = shape.getTrait(Prelude.id("mediaType"))?.toNode();
    if (media?.isStringNode()) target.contentMediaType = media.value;
  }

  private applyConstraints(shape: Shape, target: Record<string, unknown>): void {
    const lengthTrait = shape.getTrait(LengthTrait);
    if (lengthTrait) {
      if (shape.type === "list") {
        if (lengthTrait.min !== undefined) target.minItems = lengthTrait.min;
        if (lengthTrait.max !== undefined) target.maxItems = lengthTrait.max;
      } else if (shape.type === "map" || shape.type === "structure") {
        if (lengthTrait.min !== undefined) target.minProperties = lengthTrait.min;
        if (lengthTrait.max !== undefined) target.maxProperties = lengthTrait.max;
      } else {
        if (lengthTrait.min !== undefined) target.minLength = lengthTrait.min;
        if (lengthTrait.max !== undefined) target.maxLength = lengthTrait.max;
      }
    }

    const rangeTrait = shape.getTrait(RangeTrait);
    if (rangeTrait) {
      if (rangeTrait.min !== undefined) target.minimum = rangeTrait.min;
      if (rangeTrait.max !== undefined) target.maximum = rangeTrait.max;
      this.$dialect.applyExclusiveRange(target, rangeTrait.exclusiveMin, rangeTrait.exclusiveMax);
    }

    const patternTrait = shape.getTrait(PatternTrait);
    if (patternTrait) {
      target.pattern = patternTrait.pattern;
    }

    if (shape.hasTrait(UniqueItemsTrait)) {
      target.uniqueItems = true;
    }

    const formatNode = shape.getTrait(Prelude.id("format"))?.toNode();
    if (formatNode?.isStringNode()) {
      const mapped = STRING_FORMAT_MAP[formatNode.value] ?? formatNode.value;
      target.format = mapped;
    }
  }
}
