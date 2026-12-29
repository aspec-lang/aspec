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
      throw new AspecModelError(`La MapShape "${this.id.toString()}" doit définir un membre "key".`, {
        code: "MISSING_MAP_KEY",
        location: this.source,
      });
    }
    return k;
  }

  public get value(): MemberShape {
    const v = this.getMember("value");
    if (!v) {
      throw new AspecModelError(`La MapShape "${this.id.toString()}" doit définir un membre "value".`, {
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
        new AspecValidationError(`La map "${this.id.toString()}" doit définir un membre "key".`, {
          code: "MISSING_MAP_KEY",
          location: this.source,
        }),
      );
    } else {
      const keyTarget = this.key.target.target;
      if (keyTarget && !(keyTarget instanceof StringShape) && !(keyTarget instanceof EnumShape)) {
        errors.push(
          new AspecValidationError(`La clé "key" de la map "${this.id.toString()}" doit cibler un type string ou enum (reçu "${keyTarget.type}").`, {
            code: "INVALID_MAP_KEY_TYPE",
            location: this.key.target.source,
          }),
        );
      }
    }

    if (!this.hasMember("value")) {
      errors.push(
        new AspecValidationError(`La map "${this.id.toString()}" doit définir un membre "value".`, {
          code: "MISSING_MAP_VALUE",
          location: this.source,
        }),
      );
    }

    for (const [name, member] of this.members) {
      if (name !== "key" && name !== "value") {
        errors.push(
          new AspecValidationError(`Membre inattendu "${name}" dans la map "${this.id.toString()}". Seuls "key" et "value" sont autorisés.`, {
            code: "UNEXPECTED_AGGREGATE_MEMBER",
            location: member.source,
          }),
        );
      }
    }

    return errors;
  }
}
