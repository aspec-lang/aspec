import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ShapeId } from "./id";
import type { ShapeRef } from "./ref";

export function duplicateRefs(refs: readonly ShapeRef[], property: string, owner: ShapeId): AspecValidationError[] {
  const seen = new Set<string>();
  const errors: AspecValidationError[] = [];
  for (const ref of refs) {
    const id = ref.id.toString();
    if (seen.has(id)) {
      errors.push(
        new AspecValidationError(`"${id}" is listed twice in "${property}" of "${owner.toString()}".`, { code: "DUPLICATE_REFERENCE", location: ref.source }),
      );
    }
    seen.add(id);
  }
  return errors;
}
