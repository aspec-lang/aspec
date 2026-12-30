import {
    EnumShape,
    MemberShape,
    ShapeId,
    StringNode,
    StringShape,
    StructureShape,
    Trait,
    type ModelSession,
    type Node,
    type Shape,
} from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";

export class ReferencesByTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.composition", "referencesBy");
  public readonly id = ReferencesByTrait.id;
  public readonly memberName: string;

  public constructor(memberName: string, source: SourceLocation) {
    super(source);
    this.memberName = memberName;
  }

  public static fromNode(node: Node, source: SourceLocation): ReferencesByTrait {
    return new ReferencesByTrait(node.isStringNode() ? node.value : "", source);
  }

  public override toNode(): Node {
    return new StringNode(this.memberName, this.source);
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (!(target instanceof MemberShape)) return;

    if (this.memberName.trim().length === 0) {
      throw new AspecValidationError(`The discriminator member name in @referencesBy on "${target.id.toString()}" cannot be empty.`, {
        code: "INVALID_REFERENCES_BY_MEMBER",
        location: this.source,
      });
    }

    if (this.memberName === target.memberName) {
      throw new AspecValidationError(`Member "${target.id.toString()}" cannot reference itself in @referencesBy.`, {
        code: "SELF_REFERENCES_BY",
        location: this.source,
      });
    }

    const container = session.getShape(target.container);
    if (!(container instanceof StructureShape)) return;

    const discriminator = container.getMember(this.memberName);
    if (!discriminator) {
      throw new AspecValidationError(
        `Discriminator member "${this.memberName}" referenced by @referencesBy on "${target.id.toString()}" was not found in "${container.id.toString()}".`,
        { code: "UNRESOLVED_REFERENCES_BY_MEMBER", location: this.source },
      );
    }

    const discTarget = discriminator.target.target;
    if (discTarget && !(discTarget instanceof StringShape) && !(discTarget instanceof EnumShape)) {
      throw new AspecValidationError(
        `Discriminator member "${discriminator.id.toString()}" in @referencesBy must target a string or enum (got "${discTarget.type}").`,
        { code: "INVALID_REFERENCES_BY_TYPE", location: this.source },
      );
    }
  }
}
