import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ParsedMember, ParsedModelFile } from "../parser";

function checkMemberList(containerName: string, members: readonly ParsedMember[], errors: AspecValidationError[]): void {
  const seen = new Set<string>();
  for (const member of members) {
    if (seen.has(member.name)) {
      errors.push(
        new AspecValidationError(`Le membre "${member.name}" est dupliqué dans "${containerName}".`, {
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
              new AspecValidationError(`Le membre d'énumération "${entry.name}" est dupliqué dans "${shape.name}".`, {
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
    }

    return errors;
  }
}
