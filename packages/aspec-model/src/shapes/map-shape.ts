import { AspecModelError, AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { AggregateShape } from "./aggregate-shape";
import { EnumShape } from "./enum-shape";
import type { ShapeId } from "./id";
import type { MemberShape } from "./member-shape";
import { StringShape } from "./simple-shape";

export class MapShape extends AggregateShape {
  public readonly type = "map" as const;

  public constructor(id: ShapeId, members: Iterable<MemberShape> = [], traits?: Iterable<Trait>, source?: SourceLocation) {
    super(id, members, traits, source);
  }

  public get key(): MemberShape {
    const k = this.getMember("key");
    if (!k) {
      throw new AspecModelError(`MapShape "${this.id.toString()}" must define a "key" member.`, {
        code: "MISSING_MAP_KEY",
        location: this.source,
      });
    }
    return k;
  }

  public get value(): MemberShape {
    const v = this.getMember("value");
    if (!v) {
      throw new AspecModelError(`MapShape "${this.id.toString()}" must define a "value" member.`, {
        code: "MISSING_MAP_VALUE",
        location: this.source,
      });
    }
    return v;
  }

  public override validate(): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    if (!this.hasMember("key")) {
      errors.push(
        new AspecValidationError(`Map "${this.id.toString()}" must define a "key" member.`, {
          code: "MISSING_MAP_KEY",
          location: this.source,
        }),
      );
    } else {
      const keyTarget = this.key.target.target;
      if (keyTarget && !(keyTarget instanceof StringShape) && !(keyTarget instanceof EnumShape)) {
        errors.push(
          new AspecValidationError(`The "key" member of map "${this.id.toString()}" must target a string or enum type (got "${keyTarget.type}").`, {
            code: "INVALID_MAP_KEY_TYPE",
            location: this.key.target.source,
          }),
        );
      }
    }

    if (!this.hasMember("value")) {
      errors.push(
        new AspecValidationError(`Map "${this.id.toString()}" must define a "value" member.`, {
          code: "MISSING_MAP_VALUE",
          location: this.source,
        }),
      );
    }

    for (const [name, member] of this.members) {
      if (name !== "key" && name !== "value") {
        errors.push(
          new AspecValidationError(`Unexpected member "${name}" in map "${this.id.toString()}". Only "key" and "value" are allowed.`, {
            code: "UNEXPECTED_AGGREGATE_MEMBER",
            location: member.source,
          }),
        );
      }
    }

    return errors;
  }
}
