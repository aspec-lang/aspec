import { CodeWriter, NamingConvention } from "@aspec-lang/aspec-codegen";
import {
  EnumShape,
  FieldTrait,
  OperationShape,
  Prelude,
  ReservedTrait,
  ServiceShape,
  StructureShape,
  UnionShape,
  type MemberShape,
  type Shape,
} from "@aspec-lang/aspec-model";
import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { ProtobufDialect } from "../dialect";
import { ProtovalidateMapper } from "./protovalidate.mapper";
import type { ProtobufTypeMapper } from "./type-mapper";

export type ProtobufValidationMode = "none" | "protovalidate";

export class ProtobufEmitter {
  public constructor(
    private readonly writer: CodeWriter,
    private readonly typeMapper: ProtobufTypeMapper,
    private readonly dialect: ProtobufDialect,
    private readonly currentPackage: string,
    private readonly validationMode: ProtobufValidationMode = "none",
  ) {}

  public writeDocComment(shape: Shape): void {
    const docNode = shape.getTrait(Prelude.id("documentation"))?.toNode();
    if (!docNode?.isStringNode()) return;
    for (const line of docNode.value.split(/\r?\n/)) {
      this.writer.writeLine(line.trim().length > 0 ? `// ${line}` : "//");
    }
  }

  private requireFieldNumber(member: MemberShape, containerName: string): { number: number; wireName: string } {
    const fieldTrait = member.getTrait(FieldTrait);
    if (!fieldTrait || fieldTrait.number === undefined) {
      throw new AspecValidationError(`Member "${member.id.toString()}" in "${containerName}" must declare "@field(number: N)" for Protobuf code generation.`, {
        code: "MISSING_PROTOBUF_FIELD_NUMBER",
        location: member.source,
      });
    }
    const wireName = fieldTrait.name ?? NamingConvention.toSnakeCase(member.memberName);
    return { number: fieldTrait.number, wireName };
  }

  private writeReserved(shape: Shape): void {
    const reserved = shape.getTrait(ReservedTrait);
    if (!reserved) return;

    if (reserved.numbers.length > 0) {
      this.writer.writeLine(`reserved ${reserved.numbers.join(", ")};`);
    }
    if (reserved.names.length > 0) {
      this.writer.writeLine(`reserved ${reserved.names.map((n) => `"${n}"`).join(", ")};`);
    }
  }

  private formatFieldOptions(member: MemberShape): string {
    const opts: string[] = [];
    if (member.hasTrait(Prelude.id("deprecated"))) {
      opts.push("deprecated = true");
    }
    const defaultOpt = this.dialect.formatDefaultOption(member);
    if (defaultOpt) {
      opts.push(defaultOpt);
    }
    if (this.validationMode === "protovalidate") {
      opts.push(...ProtovalidateMapper.buildFieldOptions(member, this.writer));
    }
    return opts.length > 0 ? ` [${opts.join(", ")}]` : "";
  }

  public emitEnum(shape: EnumShape): void {
    this.writeDocComment(shape);
    this.writer.openBlock(`enum ${shape.id.name}`);
    if (shape.hasTrait(Prelude.id("deprecated"))) {
      this.writer.writeLine("option deprecated = true;");
    }
    for (const optLine of this.dialect.renderEnumOptions(shape)) {
      this.writer.writeLine(optLine);
    }
    this.writeReserved(shape);

    const prefix = NamingConvention.toScreamingSnakeCase(shape.id.name);
    const entriesWithNumbers: { name: string; number: number; deprecated: boolean }[] = [];

    for (const entry of shape.entries.values()) {
      const fieldTrait = entry.traits.find((t) => t.id.toString() === FieldTrait.id.toString()) as FieldTrait | undefined;
      if (!fieldTrait || fieldTrait.number === undefined) {
        throw new AspecValidationError(`Enum entry "${shape.id.toString()}.${entry.name}" must declare "@field(number: N)" for Protobuf code generation.`, {
          code: "MISSING_PROTOBUF_FIELD_NUMBER",
          location: entry.source,
        });
      }
      const rawName = fieldTrait.name ?? NamingConvention.toScreamingSnakeCase(entry.name);
      const prefixedName = rawName.startsWith(`${prefix}_`) ? rawName : `${prefix}_${rawName}`;
      entriesWithNumbers.push({
        name: prefixedName,
        number: fieldTrait.number,
        deprecated: entry.traits.some((t) => t.id.toString() === Prelude.id("deprecated").toString()),
      });
    }

    entriesWithNumbers.sort((a, b) => a.number - b.number);
    if (!entriesWithNumbers.some((e) => e.number === 0)) {
      this.writer.writeLine(`${prefix}_UNSPECIFIED = 0;`);
    }

    for (const entry of entriesWithNumbers) {
      const opt = entry.deprecated ? " [deprecated = true]" : "";
      this.writer.writeLine(`${entry.name} = ${entry.number}${opt};`);
    }

    this.writer.closeBlock();
    this.writer.writeLine();
  }

  public emitStructure(shape: StructureShape): void {
    this.writeDocComment(shape);
    this.writer.openBlock(`message ${shape.id.name}`);
    if (shape.hasTrait(Prelude.id("deprecated"))) {
      this.writer.writeLine("option deprecated = true;");
    }
    this.writeReserved(shape);

    const fields = [...shape.members.values()].map((member) => ({
      member,
      ...this.requireFieldNumber(member, shape.id.toString()),
    }));
    fields.sort((a, b) => a.number - b.number);

    for (const { member, number, wireName } of fields) {
      this.writeDocComment(member);
      const targetShape = member.target.target;
      const protoType = this.typeMapper.resolveType(targetShape, this.writer, this.currentPackage);
      const isRepeatedOrMap = targetShape?.type === "list" || targetShape?.type === "map" || protoType.startsWith("repeated ") || protoType.startsWith("map<");

      const qualifier = this.dialect.formatFieldQualifier(member, isRepeatedOrMap);
      const fieldOpts = this.formatFieldOptions(member);
      this.writer.writeLine(`${qualifier}${protoType} ${wireName} = ${number}${fieldOpts};`);
    }

    this.writer.closeBlock();
    this.writer.writeLine();
  }

  public emitUnion(shape: UnionShape): void {
    this.writeDocComment(shape);
    this.writer.openBlock(`message ${shape.id.name}`);
    if (shape.hasTrait(Prelude.id("deprecated"))) {
      this.writer.writeLine("option deprecated = true;");
    }
    this.writeReserved(shape);

    const oneofName = NamingConvention.toSnakeCase(shape.id.name);
    this.writer.openBlock(`oneof ${oneofName}`);

    const branches = [...shape.members.values()].map((member) => ({
      member,
      ...this.requireFieldNumber(member, shape.id.toString()),
    }));
    branches.sort((a, b) => a.number - b.number);

    for (const { member, number, wireName } of branches) {
      this.writeDocComment(member);
      const protoType = this.typeMapper.resolveType(member.target.target, this.writer, this.currentPackage);
      const opt = member.hasTrait(Prelude.id("deprecated")) ? " [deprecated = true]" : "";
      this.writer.writeLine(`${protoType} ${wireName} = ${number}${opt};`);
    }

    this.writer.closeBlock();
    this.writer.closeBlock();
    this.writer.writeLine();
  }

  public emitService(service: ServiceShape): void {
    this.writeDocComment(service);
    this.writer.openBlock(`service ${service.id.name}`);
    if (service.hasTrait(Prelude.id("deprecated"))) {
      this.writer.writeLine("option deprecated = true;");
    }

    for (const opRef of service.operations) {
      const op = opRef.target;
      if (!op || op.type !== "operation") continue;
      const operation = op as OperationShape;

      this.writeDocComment(operation);
      const rpcTraitNode = operation.getTrait("aspec.rpc#rpc")?.toNode();
      const customName = rpcTraitNode?.isObjectNode() ? rpcTraitNode.getMember("name")?.toJson() : undefined;
      const rpcName = typeof customName === "string" && customName.trim().length > 0 ? customName.trim() : operation.id.name;

      const inputShape = operation.input?.target;
      const outputShape = operation.output?.target;

      const inputType = this.resolveRpcIoType(inputShape);
      const outputType = this.resolveRpcIoType(outputShape);

      const clientStream = this.hasStreamingMember(inputShape) ? "stream " : "";
      const serverStream = this.hasStreamingMember(outputShape) ? "stream " : "";

      if (operation.hasTrait(Prelude.id("deprecated"))) {
        this.writer.openBlock(`rpc ${rpcName} (${clientStream}${inputType}) returns (${serverStream}${outputType})`);
        this.writer.writeLine("option deprecated = true;");
        this.writer.closeBlock();
      } else {
        this.writer.writeLine(`rpc ${rpcName} (${clientStream}${inputType}) returns (${serverStream}${outputType});`);
      }
    }

    this.writer.closeBlock();
  }

  private resolveRpcIoType(ioShape: Shape | undefined): string {
    if (!ioShape) {
      this.writer.addImport("google/protobuf/empty.proto", "google.protobuf.Empty");
      return "google.protobuf.Empty";
    }
    return this.typeMapper.resolveType(ioShape, this.writer, this.currentPackage);
  }

  private hasStreamingMember(ioShape: Shape | undefined): boolean {
    if (!ioShape || ioShape.type !== "structure") return false;
    const streamingId = Prelude.id("streaming");
    for (const member of (ioShape as StructureShape).members.values()) {
      if (member.hasTrait(streamingId)) return true;
    }
    return false;
  }
}
