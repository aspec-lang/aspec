import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import type { ParsedModelFile } from "../parser";
import { ShapeId } from "../shapes";

export class DuplicateShapeValidator {
  private constructor() {}

  public static validateFile(file: ParsedModelFile): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];
    const seenIds = new Set<string>();

    const check = (name: string, source: ParsedModelFile["source"]) => {
      const id = ShapeId.fromParts(file.namespace, name).toString();
      if (seenIds.has(id)) {
        errors.push(
          new AspecValidationError(`La shape "${id}" est déclarée plusieurs fois dans ce fichier.`, {
            code: "DUPLICATE_SHAPE",
            location: source,
          }),
        );
      } else {
        seenIds.add(id);
      }
    };

    for (const shape of file.shapes) {
      check(shape.name, shape.source);
      if (shape.kind === "operation") {
        if (shape.inlineInput) check(`${shape.name}Input`, shape.inlineInput.source);
        if (shape.inlineOutput) check(`${shape.name}Output`, shape.inlineOutput.source);
      }
    }

    return errors;
  }

  public static validateSession(session: ModelSession): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];
    const seenAcrossFiles = new Set<string>();

    for (const file of session.getFiles().values()) {
      const localSeen = new Set<string>();
      for (const shape of file.shapes) {
        const id = ShapeId.fromParts(file.namespace, shape.name).toString();
        if (localSeen.has(id)) continue;
        localSeen.add(id);

        if (seenAcrossFiles.has(id)) {
          errors.push(
            new AspecValidationError(`La shape "${id}" est déjà définie dans un autre fichier du même namespace.`, {
              code: "DUPLICATE_SHAPE",
              location: shape.source,
            }),
          );
        } else {
          seenAcrossFiles.add(id);
        }
      }
    }

    return errors;
  }
}
