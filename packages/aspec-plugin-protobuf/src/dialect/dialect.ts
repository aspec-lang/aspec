import type { EnumShape, MemberShape } from "@aspec-lang/aspec-model";

export type ProtobufSyntaxDialect = "proto3" | "edition-2023" | "edition-2024" | "proto2";

export interface ProtobufDialect {
  readonly id: ProtobufSyntaxDialect;
  renderSyntaxHeader(): string;
  formatFieldQualifier(member: MemberShape, isRepeatedOrMap: boolean): string;
  renderEnumOptions(enumShape: EnumShape): readonly string[];
  formatDefaultOption(member: MemberShape): string | undefined;
  formatReservedName(name: string): string;
}

export function formatProtoDefaultLiteral(member: MemberShape): string | undefined {
  const defNode = member.getTrait("aspec.prelude#default")?.toNode();
  if (!defNode || defNode.isNullNode() || defNode.isArrayNode() || defNode.isObjectNode()) {
    return undefined;
  }
  if (defNode.isStringNode()) {
    return JSON.stringify(defNode.value);
  }
  if (defNode.isNumberNode() || defNode.isBooleanNode()) {
    return String(defNode.value);
  }
  return undefined;
}
