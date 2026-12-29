import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ParsedModelFile } from "../parser";

export const SUPPORTED_EDITIONS: ReadonlySet<string> = new Set(["2026"]);
export const DEFAULT_EDITION = "2026";

export class ControlStatementValidator {
  private constructor() {}

  /**
   * Valide les instructions `$control` en tête de fichier (ex: `$edition: "2026"`)
   * et retourne l'édition effective du fichier.
   */
  public static validateAndExtractEdition(file: ParsedModelFile): {
    readonly edition: string;
    readonly errors: readonly AspecValidationError[];
  } {
    const errors: AspecValidationError[] = [];
    const seenKeys = new Set<string>();
    let edition = DEFAULT_EDITION;

    for (const ctrl of file.controls) {
      if (seenKeys.has(ctrl.key)) {
        errors.push(
          new AspecValidationError(`Instruction de contrôle "$${ctrl.key}" dupliquée dans ce fichier.`, {
            code: "DUPLICATE_CONTROL_STATEMENT",
            location: ctrl.source,
          }),
        );
        continue;
      }
      seenKeys.add(ctrl.key);

      if (ctrl.key !== "edition") {
        errors.push(
          new AspecValidationError(`Instruction de contrôle inconnue "$${ctrl.key}".`, {
            code: "UNKNOWN_CONTROL_STATEMENT",
            location: ctrl.source,
          }),
        );
        continue;
      }

      if (!ctrl.value.isStringNode()) {
        errors.push(
          new AspecValidationError(`La valeur de "$edition" doit être une chaîne de caractères (ex: "2026"), reçu "${ctrl.value.type}".`, {
            code: "INVALID_EDITION_TYPE",
            location: ctrl.value.source,
          }),
        );
        continue;
      }

      if (!SUPPORTED_EDITIONS.has(ctrl.value.value)) {
        errors.push(
          new AspecValidationError(`Édition Aspec non supportée : "${ctrl.value.value}". Éditions supportées : ${[...SUPPORTED_EDITIONS].join(", ")}.`, {
            code: "UNSUPPORTED_EDITION",
            location: ctrl.value.source,
          }),
        );
        continue;
      }

      edition = ctrl.value.value;
    }

    return { edition, errors };
  }
}
