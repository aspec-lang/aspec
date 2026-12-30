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
    if (!(target instanceof StructureShape)) return;

    if (this.entity.trim().length === 0) {
      throw new AspecValidationError(`The target entity name in @enriches on "${target.id.toString()}" cannot be empty.`, {
        code: "INVALID_ENRICHES_TARGET",
        location: this.source,
      });
    }

    const identifierId = Prelude.id("identifier");
    const identifierMembers = [...target.members.values()].filter((m) => m.hasTrait(identifierId));

    // 1. Exactement un membre `@identifier` obligatoire
    if (identifierMembers.length !== 1) {
      throw new AspecValidationError(
        `Structure "${target.id.toString()}" marked @enriches("${this.entity}") must declare exactly one "@identifier" member (found ${identifierMembers.length}).`,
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

    // 2. Tous les autres membres sont des slots pointant vers des structures de champs optionnels
    const slotMembers = [...target.members.values()].filter((m) => !m.hasTrait(identifierId));
    if (slotMembers.length === 0) {
      throw new AspecValidationError(
        `Structure "${target.id.toString()}" marked @enriches("${this.entity}") must declare at least one slot member besides its "@identifier".`,
        { code: "EMPTY_ENRICHMENT_SLOTS", location: this.source },
      );
    }

    for (const slot of slotMembers) {
      const slotTarget = slot.target.target;
      if (!slotTarget) continue;
      if (!(slotTarget instanceof StructureShape)) {
        throw new AspecValidationError(
          `Slot member "${slot.id.toString()}" in @enriches("${this.entity}") must target a structure containing the contributed fields (got "${slotTarget.type}").`,
          { code: "INVALID_ENRICHMENT_SLOT", location: slot.source },
        );
      }

      for (const contributedField of slotTarget.members.values()) {
        if (contributedField.hasTrait(RequiredTrait)) {
          throw new AspecValidationError(
            `Contributed field "${contributedField.id.toString()}" in slot "${slot.memberName}" of @enriches("${this.entity}") must be optional (remove @required).`,
            { code: "ENRICHMENT_MEMBER_MUST_BE_OPTIONAL", location: contributedField.source },
          );
        }
      }
    }

    // 3. Vérifier l'absence de collision avec d'autres contributions `@enriches` sur la même entité
    for (const other of session.getAllShapes().values()) {
      if (other === target || !(other instanceof StructureShape)) continue;
      const otherEnriches = other.getTrait(EnrichesTrait);
      if (!otherEnriches || otherEnriches.entity !== this.entity) continue;

      for (const slot of slotMembers) {
        const mySlotStruct = slot.target.target;
        const otherSlot = other.getMember(slot.memberName);
        const otherSlotStruct = otherSlot?.target.target;
        if (!(mySlotStruct instanceof StructureShape) || !(otherSlotStruct instanceof StructureShape)) continue;

        for (const fieldName of mySlotStruct.members.keys()) {
          if (otherSlotStruct.hasMember(fieldName)) {
            throw new AspecValidationError(
              `Duplicate contributed field "${fieldName}" in slot "${slot.memberName}" of "${this.entity}" (defined in both "${target.id.toString()}" and "${other.id.toString()}").`,
              { code: "DUPLICATE_ENRICHMENT_FIELD", location: mySlotStruct.getMember(fieldName)?.source ?? slot.source },
            );
          }
        }
      }
    }

    // 4. Si l'entité cible est présente dans la session, vérifier `@extensible` et la validité des slots
    for (const shape of session.getAllShapes().values()) {
      if (!(shape instanceof StructureShape)) continue;
      const entityTrait = shape.getTrait(EntityTrait);
      if (!entityTrait || entityTrait.getEffectiveName(shape) !== this.entity) continue;

      if (!shape.hasTrait(ExtensibleTrait)) {
        throw new AspecValidationError(
          `Structure "${target.id.toString()}" cannot enrich "${shape.id.toString()}" because entity "${this.entity}" is not marked with "@extensible".`,
          { code: "TARGET_NOT_EXTENSIBLE", location: this.source },
        );
      }

      for (const slot of slotMembers) {
        const targetSlotMember = shape.getMember(slot.memberName);
        if (!targetSlotMember || !targetSlotMember.hasTrait(ExtensibleTrait)) {
          throw new AspecValidationError(
            `Slot "${slot.memberName}" in @enriches("${this.entity}") is not an "@extensible" member on "${shape.id.toString()}".`,
            { code: "INVALID_ENRICHMENT_SLOT_NAME", location: slot.source },
          );
        }
      }
    }
  }
}
