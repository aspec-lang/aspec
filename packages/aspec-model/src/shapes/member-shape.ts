import { AspecModelError, AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { ShapeVisibility } from "../validation/visibility";
import type { ShapeId } from "./id";
import type { ShapeRef } from "./ref";
import { Shape } from "./shape";

export class MemberShape extends Shape {
  public readonly type = "member" as const;
  public readonly container: ShapeId;
  public readonly memberName: string;
  public readonly target: ShapeRef;

  public constructor(id: ShapeId, target: ShapeRef, traits?: Iterable<Trait>, source?: SourceLocation) {
    super(id, traits, source);
    if (!id.member) {
      throw new AspecModelError(`A MemberShape must have a member name in its ShapeId: "${id.toString()}".`, {
        code: "INVALID_MEMBER_SHAPE_ID",
        location: source,
      });
    }
    this.container = id.withoutMember();
    this.memberName = id.member;
    this.target = target;
  }

  public override validate(): readonly AspecValidationError[] {
    const target = this.target.target;
    if (!target) {
      return [
        new AspecValidationError(`Unresolved reference "${this.target.id.toString()}" (target of member "${this.id.toString()}").`, {
          code: "UNRESOLVED_REFERENCE",
          location: this.target.source,
        }),
      ];
    }

    if (!ShapeVisibility.canReference(target, this.id.namespace)) {
      return [
        new AspecValidationError(
          `Private shape "${target.id.toString()}" (@private) cannot be referenced from namespace "${this.id.namespace}".`,
          {
            code: "PRIVATE_SHAPE_ACCESS",
            location: this.target.source,
          },
        ),
      ];
    }

    return [];
  }
}
