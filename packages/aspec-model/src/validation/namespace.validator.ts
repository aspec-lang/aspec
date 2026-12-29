import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ParsedModelFile } from "../parser";

const NAMESPACE_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*$/;
const RESERVED_NAMESPACE_PREFIXES = ["aspec.prelude", "aspec.api"];

export class NamespaceValidator {
  private constructor() {}

  public static validate(file: ParsedModelFile, options: { readonly isSystemFile?: boolean } = {}): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];
    const ns = file.namespace;

    if (!ns || !NAMESPACE_REGEX.test(ns)) {
      errors.push(
        new AspecValidationError(`Nom de namespace invalide : "${ns}".`, {
          code: "INVALID_NAMESPACE",
          location: file.source,
        }),
      );
      return errors;
    }

    if (!options.isSystemFile) {
      const isReserved = RESERVED_NAMESPACE_PREFIXES.some((prefix) => ns === prefix || ns.startsWith(`${prefix}.`));
      if (isReserved) {
        errors.push(
          new AspecValidationError(`Le namespace "${ns}" est réservé au système Aspec et ne peut pas être déclaré dans un fichier utilisateur.`, {
            code: "RESERVED_NAMESPACE",
            location: file.source,
          }),
        );
      }
    }

    return errors;
  }
}
