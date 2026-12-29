import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude, type ModelSession } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { StructureShape, type Shape } from "../../shapes";
import { Trait } from "../trait";
import { RequiredTrait } from "./required.trait";

export class EntityTrait extends Trait {
  public static readonly id = Prelude.id("entity");
  public readonly id = EntityTrait.id;
  public readonly name?: string;
  private readonly rawNode: Node;

  public constructor(name: string | undefined, rawNode: Node, source: SourceLocation) {
    super(source);
    this.name = name;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): EntityTrait {
    if (!node.isObjectNode()) {
      return new EntityTrait(undefined, node, source);
    }
    const nameNode = node.getMember("name");
    const name = nameNode?.isStringNode() ? nameNode.value : undefined;
    return new EntityTrait(name, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public getEffectiveName(target: Shape): string {
    return this.name ?? target.id.name;
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (!(target instanceof StructureShape)) return;

    if (this.name !== undefined && this.name.trim().length === 0) {
      throw new AspecValidationError(`The "name" property of @entity on "${target.id.toString()}" cannot be empty.`, {
        code: "INVALID_ENTITY_NAME",
        location: this.source,
      });
    }

    const identifierId = Prelude.id("identifier");
    const identifierMembers = [...target.members.values()].filter((m) => m.hasTrait(identifierId));

    if (identifierMembers.length === 0) {
      throw new AspecValidationError(`Entity "${target.id.toString()}" marked with @entity must declare at least one "@identifier" member.`, {
        code: "MISSING_ENTITY_IDENTIFIER",
        location: this.source,
      });
    }

    for (const idMember of identifierMembers) {
      if (!idMember.hasTrait(RequiredTrait)) {
        throw new AspecValidationError(`Identifier member "${idMember.id.toString()}" on @entity "${target.id.toString()}" must also have "@required".`, {
          code: "ENTITY_IDENTIFIER_NOT_REQUIRED",
          location: idMember.source,
        });
      }
    }

    const effectiveName = this.getEffectiveName(target);
    for (const other of session.getAllShapes().values()) {
      if (other === target || !(other instanceof StructureShape)) continue;
      const otherEntity = other.getTrait(EntityTrait);
      if (!otherEntity) continue;

      if (otherEntity.getEffectiveName(other) === effectiveName) {
        throw new AspecValidationError(
          `Duplicate entity name "${effectiveName}" on "${target.id.toString()}" (already declared on "${other.id.toString()}").`,
          { code: "DUPLICATE_ENTITY_NAME", location: this.source },
        );
      }
    }
  }
}
