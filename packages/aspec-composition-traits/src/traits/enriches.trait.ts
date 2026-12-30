import {
  EntityTrait,
  Prelude,
  RequiredTrait,
  ShapeId,
  StringNode,
  StructureShape,
  Trait,
  type ModelSession,
  type Node,
  type Shape,
} from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { ExtensibleTrait } from "./extensible.trait";

export class EnrichesTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.composition", "enriches");
  public readonly id = EnrichesTrait.id;
  public readonly entity: string;

  public constructor(entity: string, source: SourceLocation) {
    super(source);
    this.entity = entity;
  }

  public static fromNode(node: Node, source: SourceLocation): EnrichesTrait {
    return new EnrichesTrait(node.isStringNode() ? node.value : "", source);
  }

  public override toNode(): Node {
    return new StringNode(this.entity, this.source);
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (target.type !== "structure") return;
    const struct = target as StructureShape;

    if (this.entity.trim().length === 0) {
      throw new AspecValidationError(`The target entity name in @enriches on "${struct.id.toString()}" cannot be empty.`, {
        code: "INVALID_ENRICHES_TARGET",
        location: this.source,
      });
    }

    const identifierId = Prelude.id("identifier");
    const identifierMembers = [...struct.members.values()].filter((m) => m.hasTrait(identifierId));

    if (identifierMembers.length !== 1) {
      throw new AspecValidationError(
        `Structure "${struct.id.toString()}" marked @enriches("${this.entity}") must declare exactly one "@identifier" member (found ${identifierMembers.length}).`,
        { code: "INVALID_ENRICHMENT_IDENTIFIER", location: this.source },
      );
    }

    const idMember = identifierMembers[0]!;
    if (!idMember.hasTrait(RequiredTrait)) {
      throw new AspecValidationError(`Identifier member "${idMember.id.toString()}" on @enriches("${this.entity}") must also have "@required".`, {
        code: "INVALID_ENRICHMENT_IDENTIFIER",
        location: idMember.source,
      });
    }

    const slotMembers = [...struct.members.values()].filter((m) => !m.hasTrait(identifierId));
    if (slotMembers.length === 0) {
      throw new AspecValidationError(
        `Structure "${struct.id.toString()}" marked @enriches("${this.entity}") must declare at least one slot member besides its "@identifier".`,
        { code: "EMPTY_ENRICHMENT_SLOTS", location: this.source },
      );
    }

    for (const slot of slotMembers) {
      const slotTarget = slot.target.target;
      if (!slotTarget) continue;
      if (slotTarget.type !== "structure") {
        throw new AspecValidationError(
          `Slot member "${slot.id.toString()}" in @enriches("${this.entity}") must target a structure containing the contributed fields (got "${slotTarget.type}").`,
          { code: "INVALID_ENRICHMENT_SLOT", location: slot.source },
        );
      }

      for (const contributedField of (slotTarget as StructureShape).members.values()) {
        if (contributedField.hasTrait(RequiredTrait)) {
          throw new AspecValidationError(
            `Contributed field "${contributedField.id.toString()}" in slot "${slot.memberName}" of @enriches("${this.entity}") must be optional (remove @required).`,
            { code: "ENRICHMENT_MEMBER_MUST_BE_OPTIONAL", location: contributedField.source },
          );
        }
      }
    }

    for (const other of session.getAllShapes().values()) {
      if (other === struct || other.type !== "structure") continue;
      const otherStruct = other as StructureShape;
      const otherEnriches = otherStruct.getTrait(EnrichesTrait);
      if (!otherEnriches || otherEnriches.entity !== this.entity) continue;

      for (const slot of slotMembers) {
        const mySlotStruct = slot.target.target;
        const otherSlot = otherStruct.getMember(slot.memberName);
        const otherSlotStruct = otherSlot?.target.target;
        if (mySlotStruct?.type !== "structure" || otherSlotStruct?.type !== "structure") continue;

        for (const fieldName of (mySlotStruct as StructureShape).members.keys()) {
          if ((otherSlotStruct as StructureShape).hasMember(fieldName)) {
            throw new AspecValidationError(
              `Duplicate contributed field "${fieldName}" in slot "${slot.memberName}" of "${this.entity}" (defined in both "${struct.id.toString()}" and "${otherStruct.id.toString()}").`,
              { code: "DUPLICATE_ENRICHMENT_FIELD", location: (mySlotStruct as StructureShape).getMember(fieldName)?.source ?? slot.source },
            );
          }
        }
      }
    }

    for (const shape of session.getAllShapes().values()) {
      if (shape.type !== "structure") continue;
      const entityStruct = shape as StructureShape;
      const entityTrait = entityStruct.getTrait(EntityTrait);
      if (!entityTrait || entityTrait.getEffectiveName(entityStruct) !== this.entity) continue;

      if (!entityStruct.hasTrait(ExtensibleTrait)) {
        throw new AspecValidationError(
          `Structure "${struct.id.toString()}" cannot enrich "${entityStruct.id.toString()}" because entity "${this.entity}" is not marked with "@extensible".`,
          { code: "TARGET_NOT_EXTENSIBLE", location: this.source },
        );
      }

      for (const slot of slotMembers) {
        const targetSlotMember = entityStruct.getMember(slot.memberName);
        if (!targetSlotMember || !targetSlotMember.hasTrait(ExtensibleTrait)) {
          throw new AspecValidationError(
            `Slot "${slot.memberName}" in @enriches("${this.entity}") is not an "@extensible" member on "${entityStruct.id.toString()}".`,
            { code: "INVALID_ENRICHMENT_SLOT_NAME", location: slot.source },
          );
        }
      }
    }
  }
}
