import { MemberShape, ObjectNode, ShapeId, Trait, type ModelSession, type Node, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { ReferencesByTrait } from "./references-by.trait";
import { ReferencesEntityTrait } from "./references-entity.trait";

export class ExpandableTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.composition", "expandable");
  public readonly id = ExpandableTrait.id;
  public readonly alias?: string;
  private readonly rawNode: Node;

  public constructor(alias: string | undefined, rawNode: Node, source: SourceLocation) {
    super(source);
    this.alias = alias;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): ExpandableTrait {
    if (node.isObjectNode()) {
      const asNode = node.getMember("as");
      const alias = asNode?.isStringNode() ? asNode.value : undefined;
      return new ExpandableTrait(alias, node, source);
    }
    if (node.isStringNode()) {
      return new ExpandableTrait(node.value, node, source);
    }
    return new ExpandableTrait(undefined, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public getEffectiveAlias(member: MemberShape): string {
    if (this.alias) return this.alias;
    return member.memberName.replace(/(?:Ids|Id)$/, "") || member.memberName;
  }

  public override validateShape(target: Shape, _session: ModelSession): void {
    if (target.type !== "member") return;
    const member = target as MemberShape;

    if (this.alias !== undefined && this.alias.trim().length === 0) {
      throw new AspecValidationError(`The alias in @expandable on "${member.id.toString()}" cannot be empty.`, {
        code: "INVALID_EXPANDABLE_ALIAS",
        location: this.source,
      });
    }

    if (!member.hasTrait(ReferencesEntityTrait) && !member.hasTrait(ReferencesByTrait)) {
      throw new AspecValidationError(`Member "${member.id.toString()}" marked @expandable must also declare "@referencesEntity" or "@referencesBy".`, {
        code: "EXPANDABLE_WITHOUT_REFERENCE",
        location: this.source,
      });
    }
  }
}
