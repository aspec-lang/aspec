import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import type { Node } from "../nodes";
import type { ParsedModelFile } from "../parser";

export class MetadataValidator {
  private constructor() {}

  public static validateFile(file: ParsedModelFile): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];
    const seenKeys = new Set<string>();

    for (const meta of file.metadata) {
      if (seenKeys.has(meta.key)) {
        errors.push(
          new AspecValidationError(`Metadata key "${meta.key}" is declared more than once in this file.`, {
            code: "DUPLICATE_METADATA_KEY",
            location: meta.source,
          }),
        );
        continue;
      }
      seenKeys.add(meta.key);
    }

    return errors;
  }

  public static validateSession(session: ModelSession): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];
    const globalMetadata = new Map<string, { readonly fingerprint: string; readonly node: Node }>();

    for (const file of session.getFiles().values()) {
      for (const meta of file.metadata) {
        const fingerprint = JSON.stringify(meta.value.toJson());
        const existing = globalMetadata.get(meta.key);

        if (existing && existing.fingerprint !== fingerprint) {
          errors.push(
            new AspecValidationError(`Conflict on global metadata "${meta.key}": a different value is defined in another file.`, {
              code: "CONFLICTING_METADATA_KEY",
              location: meta.source,
            }),
          );
        } else if (!existing) {
          globalMetadata.set(meta.key, { fingerprint, node: meta.value });
        }
      }
    }

    return errors;
  }
}
