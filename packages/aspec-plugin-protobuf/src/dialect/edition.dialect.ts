import { Prelude, type EnumShape, type MemberShape } from "@aspec-lang/aspec-model";
import { formatProtoDefaultLiteral, type ProtobufDialect } from "./dialect";

export class ProtobufEditionDialect implements ProtobufDialect {
  public readonly id: "edition-2023" | "edition-2024";
  private readonly editionYear: "2023" | "2024";

  public constructor(editionYear: "2023" | "2024") {
    this.editionYear = editionYear;
    this.id = `edition-${editionYear}`;
  }

  public renderSyntaxHeader(): string {
    return `edition = "${this.editionYear}";`;
  }

  public formatFieldQualifier(_member: MemberShape, _isRepeatedOrMap: boolean): string {
    // Dans Protobuf Editions (2023/2024), EXPLICIT est le défaut : ni `required` ni `optional`
    return "";
  }

  public renderEnumOptions(enumShape: EnumShape): readonly string[] {
    if (enumShape.hasTrait(Prelude.id("closed"))) {
      return ["option features.enum_type = CLOSED;"];
    }
    return [];
  }

  public formatDefaultOption(member: MemberShape): string | undefined {
    const literal = formatProtoDefaultLiteral(member);
    return literal !== undefined ? `default = ${literal}` : undefined;
  }

  public formatReservedName(name: string): string {
    return name;
  }
}
