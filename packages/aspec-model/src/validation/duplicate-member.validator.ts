import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ParsedMember, ParsedModelFile } from "../parser";

const PROPERTIES = { operation: ["input", "output", "errors"], service: ["version", "operations", "events"] };

function checkMemberList(containerName: string, members: readonly ParsedMember[], errors: AspecValidationError[]): void {
  const seen = new Set<string>();
  for (const member of members) {
    if (seen.has(member.name)) {
      errors.push(
        new AspecValidationError(`Member "${member.name}" is duplicated in "${containerName}".`, {
          code: "DUPLICATE_MEMBER",
          location: member.source,
        }),
      );
    } else {
      seen.add(member.name);
    }
  }
}

export class DuplicateMemberValidator {
  private constructor() {}

  public static validateFile(file: ParsedModelFile): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    for (const shape of file.shapes) {
      if (shape.kind === "structure" || shape.kind === "union" || shape.kind === "list" || shape.kind === "map") {
        checkMemberList(shape.name, shape.members, errors);
      } else if (shape.kind === "enum") {
        const seen = new Set<string>();
        for (const entry of shape.members) {
          if (seen.has(entry.name)) {
            errors.push(
              new AspecValidationError(`Enum member "${entry.name}" is duplicated in "${shape.name}".`, {
                code: "DUPLICATE_MEMBER",
                location: entry.source,
              }),
            );
          } else {
            seen.add(entry.name);
          }
        }
      } else if (shape.kind === "operation") {
        if (shape.inlineInput) {
          checkMemberList(`${shape.name}Input`, shape.inlineInput.members, errors);
        }
        if (shape.inlineOutput) {
          checkMemberList(`${shape.name}Output`, shape.inlineOutput.members, errors);
        }
      }

      if (shape.kind === "operation" || shape.kind === "service") {
        const seen = new Set<string>();
        for (const { name, source } of shape.properties) {
          if (!PROPERTIES[shape.kind].includes(name)) {
            errors.push(
              new AspecValidationError(`Unknown property "${name}" in ${shape.kind} "${shape.name}".`, { code: "UNKNOWN_PROPERTY", location: source }),
            );
          } else if (seen.has(name)) {
            errors.push(new AspecValidationError(`Property "${name}" is declared twice in "${shape.name}".`, { code: "DUPLICATE_PROPERTY", location: source }));
          }
          seen.add(name);
        }
      }
    }

    return errors;
  }
}
