import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import type { ParsedModelFile } from "../parser";
import { ShapeId } from "../shapes";
import { ShapeVisibility } from "./visibility";

export class UseValidator {
  private constructor() {}

  public static validateFile(file: ParsedModelFile): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];
    const localNames = new Set(file.shapes.map((s) => s.name));
    const importedByShortName = new Map<string, string>();

    for (const u of file.uses) {
      if (!u.rawTarget.includes("#") || u.rawTarget.includes("$")) {
        errors.push(
          new AspecValidationError(`Cible d'import invalide "${u.rawTarget}" dans "use". Attendu un ShapeId absolu "namespace#ShapeName".`, {
            code: "INVALID_USE_TARGET",
            location: u.source,
          }),
        );
        continue;
      }

      let id: ShapeId;
      try {
        id = ShapeId.from(u.rawTarget);
      } catch (err) {
        errors.push(
          new AspecValidationError(err instanceof Error ? err.message : `ShapeId invalide "${u.rawTarget}".`, {
            code: "INVALID_USE_TARGET",
            location: u.source,
          }),
        );
        continue;
      }

      if (id.namespace === file.namespace) {
        errors.push(
          new AspecValidationError(`Import redondant "${id.toString()}" : la shape appartient déjà au namespace courant "${file.namespace}".`, {
            code: "REDUNDANT_SELF_USE",
            location: u.source,
          }),
        );
      }

      const previousQualified = importedByShortName.get(id.name);
      if (previousQualified && previousQualified !== id.toString()) {
        errors.push(
          new AspecValidationError(`Conflit d'import sur le nom "${id.name}" entre "${previousQualified}" et "${id.toString()}".`, {
            code: "CONFLICTING_USE_IMPORT",
            location: u.source,
          }),
        );
      } else if (localNames.has(id.name)) {
        errors.push(
          new AspecValidationError(`L'import "${id.toString()}" entre en conflit avec une shape locale nommée "${id.name}" dans ce fichier.`, {
            code: "CONFLICTING_USE_IMPORT",
            location: u.source,
          }),
        );
      } else {
        importedByShortName.set(id.name, id.toString());
      }
    }

    return errors;
  }

  public static validateSession(session: ModelSession): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    for (const file of session.getFiles().values()) {
      for (const u of file.uses) {
        if (!u.rawTarget.includes("#") || u.rawTarget.includes("$")) continue;

        let id: ShapeId;
        try {
          id = ShapeId.from(u.rawTarget);
        } catch {
          continue;
        }

        const targetShape = session.getShape(id);
        if (!targetShape) {
          errors.push(
            new AspecValidationError(`La shape importée "${id.toString()}" est introuvable dans le modèle.`, {
              code: "UNRESOLVED_USE_TARGET",
              location: u.source,
            }),
          );
          continue;
        }

        if (!ShapeVisibility.canReference(targetShape, file.namespace)) {
          errors.push(
            new AspecValidationError(
              `La shape privée "${targetShape.id.toString()}" (@private) ne peut pas être importée depuis le namespace "${file.namespace}".`,
              {
                code: "PRIVATE_SHAPE_ACCESS",
                location: u.source,
              },
            ),
          );
        }
      }
    }

    return errors;
  }
}
