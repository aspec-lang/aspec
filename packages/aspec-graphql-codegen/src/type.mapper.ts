import { EnumShape, ListShape, StructureShape, UnionShape, type MemberShape, type Shape } from "@aspec-lang/aspec-model";
import type { Dialect } from "./dialect";
import { deprecated, description, fail, literal } from "./format";

export type Mode = "input" | "output";

const PRELUDE_SCALARS = new Set(["Uuid", "Email", "Uri", "Date", "Duration", "Decimal"]);

/** Turns shapes into GraphQL types, creating each type once. */
export class TypeMapper {
  public readonly scalars = new Set<string>();
  public readonly blocks = new Map<string, string>();
  private readonly owners = new Map<string, string>();

  public constructor(private readonly dialect: Dialect) {}

  public owns(name: string, shape: Shape): boolean {
    return this.owners.get(name) === shape.id.toString();
  }

  public visibleMembers(shape: StructureShape, mode: Mode): MemberShape[] {
    const hidden = mode === "input" ? "aspec.prelude#outputOnly" : "aspec.prelude#inputOnly";
    return [...shape.members.values()].filter((m) => !m.hasTrait(hidden));
  }

  public ref(shape: Shape | undefined, mode: Mode): string {
    if (!shape) return this.scalar("JSON");

    if (shape.id.namespace === "aspec.prelude") {
      if (PRELUDE_SCALARS.has(shape.id.name)) return this.scalar(shape.id.name);
      if (shape.id.name === "StringList") return "[String!]";
    }

    switch (shape.type) {
      case "string":
        return "String";
      case "integer":
        return "Int";
      case "long":
        return this.scalar("Long");
      case "float":
      case "double":
        return "Float";
      case "boolean":
        return "Boolean";
      case "timestamp":
        return this.scalar("DateTime");
      case "blob":
        return this.scalar("Base64");
      case "document":
      case "map":
        return this.scalar("JSON");
      case "list": {
        const list = shape as ListShape;
        return `[${this.ref(list.hasMember("member") ? list.member.target.target : undefined, mode)}!]`;
      }
      case "enum":
        return this.enumType(shape as EnumShape);
      case "union":
        return this.unionType(shape as UnionShape, mode);
      case "structure":
        return this.objectType(shape as StructureShape, mode);
      default:
        return fail(`Shape "${shape.id.toString()}" has no GraphQL type.`, shape);
    }
  }

  public memberType(member: MemberShape, mode: Mode): string {
    const target = member.target.target;
    const isId = member.hasTrait("aspec.prelude#identifier") || member.hasTrait("aspec.composition#referencesEntity");
    const type = isId ? (target?.type === "list" ? "[ID!]" : "ID") : this.ref(target, mode);
    const required = member.hasTrait("aspec.prelude#required") && !member.hasTrait("aspec.prelude#nullable");
    return required ? `${type}!` : type;
  }

  /** One field or argument: `name: Type = default @deprecated`. */
  public field(member: MemberShape, mode: Mode): string {
    const type = this.memberType(member, mode);
    const node = mode === "input" ? member.getTrait("aspec.prelude#default")?.toNode() : undefined;
    const value = node ? ` = ${literal(node, member.target.target)}` : "";
    // GraphQL forbids @deprecated on a required input.
    const note = mode === "input" && type.endsWith("!") ? "" : deprecated(member);
    return `${member.memberName}: ${type}${value}${note}`;
  }

  private scalar(name: string): string {
    this.scalars.add(name);
    return name;
  }

  private define(name: string, shape: Shape, build: () => string): string {
    const owner = this.owners.get(name);
    if (owner === shape.id.toString()) return name;
    if (owner) fail(`Two shapes are named "${name}" in GraphQL: "${owner}" and "${shape.id.toString()}".`, shape);

    this.owners.set(name, shape.id.toString());
    this.blocks.set(name, ""); // reserved first, so recursive types stop here
    this.blocks.set(name, description(shape) + build());
    return name;
  }

  private inputName(shape: Shape): string {
    return shape.id.name.endsWith("Input") ? shape.id.name : `${shape.id.name}Input`;
  }

  private objectType(shape: StructureShape, mode: Mode): string {
    const name = mode === "input" ? this.inputName(shape) : shape.id.name;

    return this.define(name, shape, () => {
      const members = this.visibleMembers(shape, mode);
      const lines = members.map((m) => `${description(m, "  ")}  ${this.field(m, mode)}`);
      let directive = "";
      if (mode === "output") {
        const keys = members.filter((m) => m.hasTrait("aspec.prelude#identifier")).map((m) => m.memberName);
        const isEntity = shape.hasTrait("aspec.prelude#entity") && keys.length > 0;
        directive = isEntity ? this.dialect.key(keys.join(" ")) : this.dialect.shareable;
      }
      return `${mode === "input" ? "input" : "type"} ${name}${directive} {\n${lines.join("\n") || "  _: Boolean"}\n}`;
    });
  }

  private enumType(shape: EnumShape): string {
    return this.define(shape.id.name, shape, () => {
      const values = [...shape.entries.values()].map((e) => {
        const isDeprecated = e.traits.some((t) => t.id.toString() === "aspec.prelude#deprecated");
        return `  ${e.name}${isDeprecated ? " @deprecated" : ""}`;
      });
      return `enum ${shape.id.name} {\n${values.join("\n")}\n}`;
    });
  }

  private unionType(shape: UnionShape, mode: Mode): string {
    const members = [...shape.members.values()];

    if (mode === "input") {
      const name = this.inputName(shape);
      return this.define(name, shape, () => {
        const lines = members.map((m) => `  ${m.memberName}: ${this.ref(m.target.target, mode)}`);
        return `input ${name} @oneOf {\n${lines.join("\n")}\n}`;
      });
    }

    return this.define(shape.id.name, shape, () => {
      const targets = members.map((m) => m.target.target);
      if (!targets.every((t) => t instanceof StructureShape) || new Set(targets).size !== targets.length) {
        fail(`Union "${shape.id.toString()}" needs a different structure for each member in GraphQL.`, shape);
      }
      return `union ${shape.id.name} = ${targets.map((t) => this.ref(t, mode)).join(" | ")}`;
    });
  }
}
