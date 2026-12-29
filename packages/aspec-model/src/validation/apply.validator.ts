import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import { ShapeVisibility } from "./visibility";

export class ApplyValidator {
  private constructor() {}

  public static validateSession(session: ModelSession): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    for (const [fileId, file] of session.getFiles()) {
      const isSystemFile = session.isReadonlyFile(fileId);
      const ctx = session.resolver.createContext(fileId, file);

      for (const applyStmt of file.applies) {
        const targetShape = session.resolver.resolveShape(applyStmt.rawTarget, ctx);

        if (!targetShape) {
          errors.push(
            new AspecValidationError(`Cible introuvable "${applyStmt.rawTarget}" dans l'instruction "apply".`, {
              code: "UNRESOLVED_APPLY_TARGET",
              location: applyStmt.source,
            }),
          );
          continue;
        }

        const targetFile = targetShape.source.file;
        if (!isSystemFile && targetFile && session.isReadonlyFile(targetFile)) {
          errors.push(
            new AspecValidationError(`Impossible d'appliquer des traits via "apply" sur la shape système verrouillée "${targetShape.id.toString()}".`, {
              code: "READONLY_APPLY_TARGET",
              location: applyStmt.source,
            }),
          );
          continue;
        }

        if (!ShapeVisibility.canReference(targetShape, file.namespace)) {
          errors.push(
            new AspecValidationError(
              `La shape privée "${targetShape.id.toString()}" (@private) ne peut pas être modifiée par "apply" depuis le namespace "${file.namespace}".`,
              {
                code: "PRIVATE_SHAPE_ACCESS",
                location: applyStmt.source,
              },
            ),
          );
        }
      }
    }

    return errors;
  }
}
