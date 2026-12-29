import { AspecModelError, AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { AggregateShape } from "./aggregate-shape";
import type { ShapeId } from "./id";
import type { MemberShape } from "./member-shape";

export class ListShape extends AggregateShape {
  public readonly type = "list" as const;

  public constructor(id: ShapeId, members: Iterable<MemberShape> = [], traits?: Iterable<Trait>, source?: SourceLocation) {
    super(id, members, traits, source);
  }

  public get member(): MemberShape {
    const m = this.getMember("member");
    if (!m) {
      throw new AspecModelError(`ListShape "${this.id.toString()}" must define a "member" member.`, {
        code: "MISSING_LIST_MEMBER",
        location: this.source,
      });
    }
    return m;
  }

  public override validate(): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    if (!this.hasMember("member")) {
      errors.push(
        new AspecValidationError(`List "${this.id.toString()}" must define a "member" member.`, {
          code: "MISSING_LIST_MEMBER",
          location: this.source,
        }),
      );
    }

    for (const [name, member] of this.members) {
      if (name !== "member") {
        errors.push(
          new AspecValidationError(`Unexpected member "${name}" in list "${this.id.toString()}". Only "member" is allowed.`, {
            code: "UNEXPECTED_AGGREGATE_MEMBER",
            location: member.source,
          }),
        );
      }
    }

    return errors;
  }
}
