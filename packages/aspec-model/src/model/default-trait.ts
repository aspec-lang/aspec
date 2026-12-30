import { ObjectNode, type Node } from "../nodes";
import { StructureShape, type Shape } from "../shapes";
import { Prelude } from "./prelude";

/**
 * Complète la valeur d'un trait avec les `@default` de sa définition, à toute profondeur.
 * Renvoie le même objet `node` s'il n'y a rien à ajouter.
 */
export function withDefaults(node: Node, definition: Shape | undefined, shapes: ReadonlyMap<string, Shape>): Node {
  if (!(definition instanceof StructureShape) || !node.isObjectNode()) return node;

  const members = new Map(node.members);
  let changed = false;

  for (const member of definition.members.values()) {
    const current = members.get(member.memberName);
    const next = current ? withDefaults(current, shapes.get(member.target.id.toString()), shapes) : member.getTrait(Prelude.id("default"))?.toNode();

    if (next && next !== current) {
      members.set(member.memberName, next);
      changed = true;
    }
  }

  return changed ? new ObjectNode(members, node.source) : node;
}
