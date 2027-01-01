import { EnumShape, ListShape, MapShape, Prelude, RequiredTrait, StructureShape, UnionShape, type MemberShape, type Shape } from "@aspec-lang/aspec-model";
import type { OpenApiDialect } from "../../dialect";
import { applyShapeAnnotations, applyShapeConstraints } from "./constraint.applier";
import { AspecValidationError } from "@aspec-lang/aspec-utils";

const NAMED_PRELUDE_TYPES = new Set(["Decimal", "Uuid", "Email", "Uri", "Date", "Duration", "Unit", "StringList", "StringMap"]);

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

    if (shape.id.namespace === Prelude.namespace && !NAMED_PRELUDE_TYPES.has(shape.id.name)) {
      return this.mapPrimitive(shape);
    }

    const name = this.getSchemaName(shape);
    if (!this.$schemas.has(name)) {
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
    let schema = this.refOrInline(member.target.target);

    const overrides: Record<string, unknown> = {};
    applyShapeAnnotations(member, overrides);
    applyShapeConstraints(member, overrides, this.$dialect);

    if (Object.keys(overrides).length > 0) {
      schema = "$ref" in schema ? { allOf: [schema], ...overrides } : { ...schema, ...overrides };
    }

    if (member.hasTrait(Prelude.id("nullable"))) {
      schema = this.$dialect.makeNullable(schema);
    }

    return schema;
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
      default:
        return {};
    }
  }

  private buildShapeSchema(shape: Shape): Record<string, unknown> {
    let schema: Record<string, unknown>;

    if (shape.type === "structure") {
      schema = this.buildObjectFromMembers([...(shape as StructureShape).members.values()]);
    } else if (shape.type === "union") {
      const variants = [...(shape as UnionShape).members.values()].map((m) => ({
        type: "object",
        properties: { [m.memberName]: this.mapMember(m) },
        required: [m.memberName],
      }));
      schema = { oneOf: variants };
    } else if (shape.type === "enum") {
      schema = { type: "string", enum: [...(shape as EnumShape).entries.values()].map((e) => e.value) };
    } else if (shape.type === "list") {
      const list = shape as ListShape;
      schema = { type: "array", items: list.hasMember("member") ? this.mapMember(list.member) : {} };
    } else if (shape.type === "map") {
      const map = shape as MapShape;
      schema = { type: "object", additionalProperties: map.hasMember("value") ? this.mapMember(map.value) : {} };
    } else {
      schema = this.mapPrimitive(shape);
    }

    applyShapeAnnotations(shape, schema);
    applyShapeConstraints(shape, schema, this.$dialect);
    return schema;
  }

  /** Adds a schema that has no shape of its own. */
  public addSchema(name: string, schema: Record<string, unknown>): Record<string, unknown> {
    const key = `generated:${name}`;
    if (!this.$schemaNames.has(key)) {
      if (this.$schemas.has(name)) {
        throw new AspecValidationError(`Schema name "${name}" is already used.`, { code: "DUPLICATE_SCHEMA_NAME" });
      }
      this.$schemaNames.set(key, name);
      this.$schemas.set(name, schema);
    }
    return { $ref: `#/components/schemas/${name}` };
  }
}
