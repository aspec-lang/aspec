import { computed, type ReadonlySignal } from "@aspec-lang/aspec-utils";
import { MemberShape, ShapeRef, type Shape } from "../shapes";
import { MetaTrait, type Trait } from "../traits";
import { ShapeVisibility } from "../validation/visibility";

/**
 * Résout `champ: Structure$membre` : le membre prend le type du membre source et hérite
 * de ses traits, sauf ceux déclarés `contextual`. Les traits écrits localement gagnent.
 *
 * Renvoie `false` s'il n'y a rien à faire ou si la référence est invalide (cycle, structure
 * privée) : `MemberShape.validate()` signale alors l'erreur.
 */
export function inheritMember(member: MemberShape, shapes: ReadonlySignal<ReadonlyMap<string, Shape>>): boolean {
  const all = shapes.get();
  const sources: MemberShape[] = [];
  const seen = new Set<string>([member.id.toString()]);
  let targetId = member.declaredTarget.id;

  let next = all.get(targetId.toString());
  while (next instanceof MemberShape) {
    const container = all.get(next.container.toString());
    if (seen.has(next.id.toString()) || (container && !ShapeVisibility.canReference(container, member.id.namespace))) {
      return false;
    }
    seen.add(next.id.toString());
    sources.push(next);
    targetId = next.declaredTarget.id;
    next = all.get(targetId.toString());
  }
  if (sources.length === 0) return false;

  const isContextual = (trait: Trait) => all.get(trait.id.toString())?.getTrait(MetaTrait)?.contextual === true;

  const traits = new Map<string, Trait>();
  // Du plus lointain au plus proche : le plus proche l'emporte.
  for (const source of sources.reverse()) {
    for (const [id, trait] of source.traits) {
      if (!isContextual(trait)) traits.set(id, trait);
    }
  }
  for (const [id, trait] of member.traits) traits.set(id, trait);

  const resolver = computed(() => shapes.get().get(targetId.toString()));
  member.retarget(new ShapeRef(targetId, resolver, member.declaredTarget.source));
  member.setTraits(traits.values());
  return true;
}
