import type { CodeWriter } from "@aspec-lang/aspec-codegen";
import {
  LengthTrait,
  ListShape,
  MapShape,
  PatternTrait,
  Prelude,
  RangeTrait,
  RequiredTrait,
  UniqueItemsTrait,
  type MemberShape,
  type Shape,
} from "@aspec-lang/aspec-model";

const PROTOVALIDATE_IMPORT = "buf/validate/validate.proto";

function numericRuleKey(shape: Shape | undefined): string {
  switch (shape?.type) {
    case "integer":
      return "int32";
    case "long":
      return "int64";
    case "float":
      return "float";
    case "double":
      return "double";
    default:
      return "double";
  }
}

function formatProtoRulesObject(rules: Record<string, string | number | boolean>): string {
  const entries = Object.entries(rules).map(([k, v]) => `${k}: ${typeof v === "string" ? JSON.stringify(v) : String(v)}`);
  return `{ ${entries.join(", ")} }`;
}

export class ProtovalidateMapper {
  public static buildFieldOptions(member: MemberShape, writer: CodeWriter): string[] {
    const options: string[] = [];
    const target = member.target.target;

    const getTrait = <T>(ctorOrId: any): T | undefined => (member.getTrait(ctorOrId) ?? (target ? target.getTrait(ctorOrId) : undefined)) as T | undefined;

    if (member.hasTrait(RequiredTrait)) {
      options.push("(buf.validate.field).required = true");
    }

    // 1. Contraintes de chaîne (@length, @pattern, @format)
    if (target?.type === "string") {
      const stringRules: Record<string, string | number | boolean> = {};
      const length = getTrait<LengthTrait>(LengthTrait);
      if (length?.min !== undefined) stringRules.min_len = length.min;
      if (length?.max !== undefined) stringRules.max_len = length.max;

      const pattern = getTrait<PatternTrait>(PatternTrait);
      if (pattern) stringRules.pattern = pattern.pattern;

      const formatNode = getTrait<{ toNode(): { isStringNode(): boolean; value: string } }>(Prelude.id("format"))?.toNode();
      if (formatNode?.isStringNode()) {
        switch (formatNode.value) {
          case "email":
            stringRules.email = true;
            break;
          case "uuid":
            stringRules.uuid = true;
            break;
          case "uri":
            stringRules.uri = true;
            break;
          case "hostname":
            stringRules.hostname = true;
            break;
          case "ipv4":
            stringRules.ipv4 = true;
            break;
          case "ipv6":
            stringRules.ipv6 = true;
            break;
        }
      }

      if (Object.keys(stringRules).length > 0) {
        options.push(`(buf.validate.field).string = ${formatProtoRulesObject(stringRules)}`);
      }
    }

    // 2. Contraintes numériques (@range)
    const range = getTrait<RangeTrait>(RangeTrait);
    if (range) {
      const numRules: Record<string, number> = {};
      if (range.min !== undefined) numRules.gte = range.min;
      if (range.max !== undefined) numRules.lte = range.max;
      if (range.exclusiveMin !== undefined) numRules.gt = range.exclusiveMin;
      if (range.exclusiveMax !== undefined) numRules.lt = range.exclusiveMax;

      if (Object.keys(numRules).length > 0) {
        const key = numericRuleKey(target);
        options.push(`(buf.validate.field).${key} = ${formatProtoRulesObject(numRules)}`);
      }
    }

    // 3. Contraintes de liste (@length, @uniqueItems)
    if (target instanceof ListShape || target?.id.toString() === "aspec.prelude#StringList") {
      const repeatedRules: Record<string, number | boolean> = {};
      const length = getTrait<LengthTrait>(LengthTrait);
      if (length?.min !== undefined) repeatedRules.min_items = length.min;
      if (length?.max !== undefined) repeatedRules.max_items = length.max;
      if (member.hasTrait(UniqueItemsTrait) || target.hasTrait(UniqueItemsTrait)) {
        repeatedRules.unique = true;
      }

      if (Object.keys(repeatedRules).length > 0) {
        options.push(`(buf.validate.field).repeated = ${formatProtoRulesObject(repeatedRules)}`);
      }
    }

    // 4. Contraintes de map (@length)
    if (target instanceof MapShape || target?.id.toString() === "aspec.prelude#StringMap") {
      const mapRules: Record<string, number> = {};
      const length = getTrait<LengthTrait>(LengthTrait);
      if (length?.min !== undefined) mapRules.min_pairs = length.min;
      if (length?.max !== undefined) mapRules.max_pairs = length.max;

      if (Object.keys(mapRules).length > 0) {
        options.push(`(buf.validate.field).map = ${formatProtoRulesObject(mapRules)}`);
      }
    }

    if (options.length > 0) {
      writer.addImport(PROTOVALIDATE_IMPORT, "buf.validate");
    }

    return options;
  }
}
