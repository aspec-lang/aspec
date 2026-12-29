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
      throw new AspecModelError(`Un MemberShape doit avoir un nom de membre dans son ShapeId : "${id.toString()}".`, {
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
        new AspecValidationError(`Référence non résolue "${this.target.id.toString()}" (cible du membre "${this.id.toString()}").`, {
          code: "UNRESOLVED_REFERENCE",
          location: this.target.source,
        }),
      ];
    }

    if (!ShapeVisibility.canReference(target, this.id.namespace)) {
      return [
        new AspecValidationError(
          `La shape privée "${target.id.toString()}" (@private) ne peut pas être référencée depuis le namespace "${this.id.namespace}".`,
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
