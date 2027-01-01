import { RequiredTrait, type EnumShape, type MemberShape } from "@aspec-lang/aspec-model";
import type { ProtobufDialect } from "./dialect";

export class Proto3Dialect implements ProtobufDialect {
  public readonly id = "proto3" as const;

  public renderSyntaxHeader(): string {
    return 'syntax = "proto3";';
  }

  public formatFieldQualifier(member: MemberShape, isRepeatedOrMap: boolean): string {
    if (isRepeatedOrMap) return "";
    return member.hasTrait(RequiredTrait) ? "" : "optional ";
  }

  public renderEnumOptions(_enumShape: EnumShape): readonly string[] {
    return [];
  }

  public formatDefaultOption(_member: MemberShape): string | undefined {
    // proto3 n'autorise pas l'option `[default = ...]`
    return undefined;
  }

  public formatReservedName(name: string): string {
    return `"${name}"`;
  }
}
