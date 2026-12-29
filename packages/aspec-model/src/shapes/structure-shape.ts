import type { SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { AggregateShape } from "./aggregate-shape";
import type { ShapeId } from "./id";
import type { MemberShape } from "./member-shape";

export class StructureShape extends AggregateShape {
  public readonly type = "structure" as const;
  public readonly isInline: boolean;

  public constructor(id: ShapeId, members: Iterable<MemberShape> = [], traits?: Iterable<Trait>, source?: SourceLocation, isInline = false) {
    super(id, members, traits, source);
    this.isInline = isInline;
  }
}
