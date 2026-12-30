import { CodeWriter } from "@aspec-lang/aspec-codegen";
import { ListShape, MapShape, Prelude, SimpleShape, type Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError } from "@aspec-lang/aspec-utils";

const SIMPLE_SHAPE_TYPES = new Set(["string", "integer", "long", "float", "double", "boolean", "blob", "timestamp", "document"]);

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

    if (SIMPLE_SHAPE_TYPES.has(shape.type)) {
      return this.mapPrimitiveKind(shape as SimpleShape, writer);
    }

    if (shape.type === "list") {
      const listShape = shape as ListShape;
      const itemTarget = listShape.hasMember("member") ? listShape.member.target.target : undefined;
      if (itemTarget?.type === "list" || itemTarget?.type === "map") {
        throw new AspecValidationError(
          `Protobuf does not allow nested repeated/map directly in list "${shape.id.toString()}". Wrap the inner collection in a structure.`,
          { code: "PROTOBUF_NESTED_COLLECTION", location: shape.source },
        );
      }
      const innerType = this.resolveType(itemTarget, writer, currentPackage);
      return `repeated ${innerType}`;
    }

    if (shape.type === "map") {
      const mapShape = shape as MapShape;
      const keyTarget = mapShape.hasMember("key") ? mapShape.key.target.target : undefined;
      const valTarget = mapShape.hasMember("value") ? mapShape.value.target.target : undefined;
      if (valTarget?.type === "list" || valTarget?.type === "map") {
        throw new AspecValidationError(`Protobuf does not allow repeated/map values directly in map "${shape.id.toString()}". Wrap the value in a structure.`, {
          code: "PROTOBUF_NESTED_COLLECTION",
          location: shape.source,
        });
      }
      const keyType = keyTarget?.type === "enum" ? "string" : this.resolveType(keyTarget, writer, currentPackage);
      const valType = this.resolveType(valTarget, writer, currentPackage);
      return `map<${keyType}, ${valType}>`;
    }

    if (shape.type === "structure" || shape.type === "union" || shape.type === "enum") {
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
        throw new AspecValidationError(`Cannot map shape "${shape.id.toString()}" (type "${shape.type}") to a Protobuf type.`, {
          code: "PROTOBUF_UNSUPPORTED_TYPE",
          location: shape.source,
        });
    }
  }
}
