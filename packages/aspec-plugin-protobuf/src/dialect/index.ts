import type { ProtobufDialect, ProtobufSyntaxDialect } from "./dialect";
import { ProtobufEditionDialect } from "./edition.dialect";
import { Proto2Dialect } from "./proto2.dialect";
import { Proto3Dialect } from "./proto3.dialect";

export * from "./dialect";
export * from "./edition.dialect";
export * from "./proto2.dialect";
export * from "./proto3.dialect";

export function resolveProtobufDialect(syntax: ProtobufSyntaxDialect = "proto3"): ProtobufDialect {
  switch (syntax) {
    case "edition-2023":
      return new ProtobufEditionDialect("2023");
    case "edition-2024":
      return new ProtobufEditionDialect("2024");
    case "proto2":
      return new Proto2Dialect();
    case "proto3":
    default:
      return new Proto3Dialect();
  }
}
