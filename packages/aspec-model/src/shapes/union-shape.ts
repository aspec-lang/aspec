import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { AggregateShape } from "./aggregate-shape";
import type { ShapeId } from "./id";
import type { MemberShape } from "./member-shape";

export class UnionShape extends AggregateShape {
  public readonly type = "union" as const;

  public constructor(id: ShapeId, members: Iterable<MemberShape> = [], traits?: Iterable<Trait>, source?: SourceLocation) {
    super(id, members, traits, source);
  }

  public override validate(): readonly AspecValidationError[] {
    if (this.members.size === 0) {
      return [
        new AspecValidationError(`Union "${this.id.toString()}" must declare at least one member.`, {
          code: "EMPTY_UNION",
          location: this.source,
        }),
      ];
    }
    return [];
  }
}
