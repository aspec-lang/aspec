import { ListShape, MemberShape, ShapeId, StringNode, StringShape, Trait, type ModelSession, type Node, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";

export class ReferencesEntityTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.composition", "referencesEntity");
  public readonly id = ReferencesEntityTrait.id;
  public readonly entity: string;

  public constructor(entity: string, source: SourceLocation) {
    super(source);
    this.entity = entity;
  }

  public static fromNode(node: Node, source: SourceLocation): ReferencesEntityTrait {
    return new ReferencesEntityTrait(node.isStringNode() ? node.value : "", source);
  }

  public override toNode(): Node {
    return new StringNode(this.entity, this.source);
  }

  public override validateShape(target: Shape, _session: ModelSession): void {
    if (!(target instanceof MemberShape)) return;

    if (this.entity.trim().length === 0) {
      throw new AspecValidationError(`The entity name in @referencesEntity on "${target.id.toString()}" cannot be empty.`, {
        code: "INVALID_ENTITY_REFERENCE",
        location: this.source,
      });
    }

    const memberTarget = target.target.target;
    if (!memberTarget) return;

    const isString = memberTarget instanceof StringShape;
    const isStringList = memberTarget instanceof ListShape && memberTarget.hasMember("member") && memberTarget.member.target.target instanceof StringShape;

    if (!isString && !isStringList) {
      throw new AspecValidationError(
        `Member "${target.id.toString()}" marked @referencesEntity must target a string or list of strings (got "${memberTarget.type}").`,
        { code: "INVALID_ENTITY_REFERENCE_TYPE", location: this.source },
      );
    }
  }
}
