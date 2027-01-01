import { RequiredTrait, type EnumShape, type MemberShape } from "@aspec-lang/aspec-model";
import { formatProtoDefaultLiteral, type ProtobufDialect } from "./dialect";

export class Proto2Dialect implements ProtobufDialect {
  public readonly id = "proto2" as const;

  public renderSyntaxHeader(): string {
    return 'syntax = "proto2";';
  }

  public formatFieldQualifier(member: MemberShape, isRepeatedOrMap: boolean): string {
    if (isRepeatedOrMap) return "";
    return member.hasTrait(RequiredTrait) ? "required " : "optional ";
  }

  public renderEnumOptions(_enumShape: EnumShape): readonly string[] {
    return [];
  }

  public formatDefaultOption(member: MemberShape): string | undefined {
    const literal = formatProtoDefaultLiteral(member);
    return literal !== undefined ? `default = ${literal}` : undefined;
  }

  public formatReservedName(name: string): string {
    return `"${name}"`;
  }
}
