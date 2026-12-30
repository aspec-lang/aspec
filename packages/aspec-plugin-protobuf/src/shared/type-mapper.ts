import { CodeWriter } from "@aspec-lang/aspec-codegen";
import { EnumShape, ListShape, MapShape, Prelude, SimpleShape, StructureShape, UnionShape, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError } from "@aspec-lang/aspec-utils";

export class ProtobufTypeMapper {
  public resolveType(shape: Shape | undefined, writer: CodeWriter, currentPackage: string): string {
    if (!shape) {
      return "bytes";
    }

    if (shape.id.namespace === Prelude.namespace) {
      switch (shape.id.name) {
        case "Unit":
          writer.addImport("google/protobuf/empty.proto", "google.protobuf.Empty");
          return "google.protobuf.Empty";
        case "Timestamp":
          writer.addImport("google/protobuf/timestamp.proto", "google.protobuf.Timestamp");
          return "google.protobuf.Timestamp";
        case "Duration":
          writer.addImport("google/protobuf/duration.proto", "google.protobuf.Duration");
          return "google.protobuf.Duration";
        case "Document":
          writer.addImport("google/protobuf/struct.proto", "google.protobuf.Struct");
          return "google.protobuf.Struct";
        case "StringList":
          return "repeated string";
        case "StringMap":
          return "map<string, string>";
        case "Decimal":
        case "Uuid":
        case "Email":
        case "Uri":
        case "Date":
          return "string";
      }
    }

    if (shape instanceof SimpleShape) {
      return this.mapPrimitiveKind(shape, writer);
    }

    if (shape instanceof ListShape) {
      const itemTarget = shape.hasMember("member") ? shape.member.target.target : undefined;
      if (itemTarget instanceof ListShape || itemTarget instanceof MapShape) {
        throw new AspecValidationError(
          `Protobuf does not allow nested repeated/map directly in list "${shape.id.toString()}". Wrap the inner collection in a structure.`,
          { code: "PROTOBUF_NESTED_COLLECTION", location: shape.source },
        );
      }
      const innerType = this.resolveType(itemTarget, writer, currentPackage);
      return `repeated ${innerType}`;
    }

    if (shape instanceof MapShape) {
      const keyTarget = shape.hasMember("key") ? shape.key.target.target : undefined;
      const valTarget = shape.hasMember("value") ? shape.value.target.target : undefined;
      if (valTarget instanceof ListShape || valTarget instanceof MapShape) {
        throw new AspecValidationError(`Protobuf does not allow repeated/map values directly in map "${shape.id.toString()}". Wrap the value in a structure.`, {
          code: "PROTOBUF_NESTED_COLLECTION",
          location: shape.source,
        });
      }
      const keyType = keyTarget instanceof EnumShape ? "string" : this.resolveType(keyTarget, writer, currentPackage);
      const valType = this.resolveType(valTarget, writer, currentPackage);
      return `map<${keyType}, ${valType}>`;
    }

    if (shape instanceof StructureShape || shape instanceof UnionShape || shape instanceof EnumShape) {
      if (shape.id.namespace !== currentPackage) {
        return `${shape.id.namespace}.${shape.id.name}`;
      }
      return shape.id.name;
    }

    return "bytes";
  }

  private mapPrimitiveKind(shape: SimpleShape, writer: CodeWriter): string {
    switch (shape.type) {
      case "string":
        return "string";
      case "integer":
        return "int32";
      case "long":
        return "int64";
      case "float":
        return "float";
      case "double":
        return "double";
      case "boolean":
        return "bool";
      case "blob":
        return "bytes";
      case "timestamp":
        writer.addImport("google/protobuf/timestamp.proto", "google.protobuf.Timestamp");
        return "google.protobuf.Timestamp";
      case "document":
        writer.addImport("google/protobuf/struct.proto", "google.protobuf.Struct");
        return "google.protobuf.Struct";
      default:
        // return "bytes";
        throw new AspecValidationError(`Cannot map shape "${shape.id.toString()}" (type "${shape.type}") to a Protobuf type.`, {
          code: "PROTOBUF_UNSUPPORTED_TYPE",
          location: shape.source,
        });
    }
  }
}
