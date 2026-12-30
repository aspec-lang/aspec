import { MemberShape, ShapeId, StringNode, StructureShape, Trait, type ModelSession, type Node, type Shape } from "@aspec-lang/aspec-model";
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
    if (target.type !== "member") return;
    const member = target as MemberShape;

    if (this.memberName.trim().length === 0) {
      throw new AspecValidationError(`The discriminator member name in @referencesBy on "${member.id.toString()}" cannot be empty.`, {
        code: "INVALID_REFERENCES_BY_MEMBER",
        location: this.source,
      });
    }

    if (this.memberName === member.memberName) {
      throw new AspecValidationError(`Member "${member.id.toString()}" cannot reference itself in @referencesBy.`, {
        code: "SELF_REFERENCES_BY",
        location: this.source,
      });
    }

    const container = session.getShape(member.container);
    if (container?.type !== "structure") return;
    const containerStruct = container as StructureShape;

    const discriminator = containerStruct.getMember(this.memberName);
    if (!discriminator) {
      throw new AspecValidationError(
        `Discriminator member "${this.memberName}" referenced by @referencesBy on "${member.id.toString()}" was not found in "${containerStruct.id.toString()}".`,
        { code: "UNRESOLVED_REFERENCES_BY_MEMBER", location: this.source },
      );
    }

    const discTarget = discriminator.target.target;
    if (discTarget && discTarget.type !== "string" && discTarget.type !== "enum") {
      throw new AspecValidationError(
        `Discriminator member "${discriminator.id.toString()}" in @referencesBy must target a string or enum (got "${discTarget.type}").`,
        { code: "INVALID_REFERENCES_BY_TYPE", location: this.source },
      );
    }
  }
}
