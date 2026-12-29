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
            new AspecValidationError(`Target "${applyStmt.rawTarget}" not found in the "apply" statement.`, {
              code: "UNRESOLVED_APPLY_TARGET",
              location: applyStmt.source,
            }),
          );
          continue;
        }

        const targetFile = targetShape.source.file;
        if (!isSystemFile && targetFile && session.isReadonlyFile(targetFile)) {
          errors.push(
            new AspecValidationError(`Cannot apply traits with "apply" to the locked system shape "${targetShape.id.toString()}".`, {
              code: "READONLY_APPLY_TARGET",
              location: applyStmt.source,
            }),
          );
          continue;
        }

        if (!ShapeVisibility.canReference(targetShape, file.namespace)) {
          errors.push(
            new AspecValidationError(
              `Private shape "${targetShape.id.toString()}" (@private) cannot be modified by "apply" from namespace "${file.namespace}".`,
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
