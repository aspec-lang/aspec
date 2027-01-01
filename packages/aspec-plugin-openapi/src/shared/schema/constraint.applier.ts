import { LengthTrait, PatternTrait, Prelude, RangeTrait, UniqueItemsTrait, type Shape } from "@aspec-lang/aspec-model";
import type { OpenApiDialect } from "../../dialect";
import { applyComposition, applyExtensions } from "../composition";
import { exampleValues } from "@aspec-lang/aspec-codegen";

const STRING_FORMAT_MAP: Record<string, string> = {
  uuid: "uuid",
  email: "email",
  uri: "uri",
  hostname: "hostname",
  ipv4: "ipv4",
  ipv6: "ipv6",
  phone: "phone",
  date: "date",
  time: "time",
  duration: "duration",
  decimal: "decimal",
};

export function applyShapeAnnotations(shape: Shape, target: Record<string, unknown>): void {
  const doc = shape.getTrait(Prelude.id("documentation"))?.toNode();
  if (doc?.isStringNode()) target.description = doc.value;

  const title = shape.getTrait(Prelude.id("title"))?.toNode();
  if (title?.isStringNode()) target.title = title.value;

  if (shape.hasTrait(Prelude.id("deprecated"))) target.deprecated = true;
  if (shape.hasTrait(Prelude.id("outputOnly"))) target.readOnly = true;
  if (shape.hasTrait(Prelude.id("inputOnly"))) target.writeOnly = true;
  if (shape.hasTrait(Prelude.id("sensitive"))) target.format = "password";

  const def = shape.getTrait(Prelude.id("default"))?.toNode();
  if (def !== undefined) target.default = def.toJson();

  const media = shape.getTrait(Prelude.id("mediaType"))?.toNode();
  if (media?.isStringNode()) target.contentMediaType = media.value;

  applyComposition(shape, target);
  applyExtensions(shape, target);
}

export function applyShapeConstraints(shape: Shape, target: Record<string, unknown>, dialect: OpenApiDialect): void {
  const lengthTrait = shape.getTrait(LengthTrait);
  if (lengthTrait) {
    if (shape.type === "list") {
      if (lengthTrait.min !== undefined) target.minItems = lengthTrait.min;
      if (lengthTrait.max !== undefined) target.maxItems = lengthTrait.max;
    } else if (shape.type === "map" || shape.type === "structure") {
      if (lengthTrait.min !== undefined) target.minProperties = lengthTrait.min;
      if (lengthTrait.max !== undefined) target.maxProperties = lengthTrait.max;
    } else {
      if (lengthTrait.min !== undefined) target.minLength = lengthTrait.min;
      if (lengthTrait.max !== undefined) target.maxLength = lengthTrait.max;
    }
  }

  const rangeTrait = shape.getTrait(RangeTrait);
  if (rangeTrait) {
    if (rangeTrait.min !== undefined) target.minimum = rangeTrait.min;
    if (rangeTrait.max !== undefined) target.maximum = rangeTrait.max;
    dialect.applyExclusiveRange(target, rangeTrait.exclusiveMin, rangeTrait.exclusiveMax);
  }

  const patternTrait = shape.getTrait(PatternTrait);
  if (patternTrait) {
    target.pattern = patternTrait.pattern;
  }

  if (shape.hasTrait(UniqueItemsTrait)) {
    target.uniqueItems = true;
  }

  const formatNode = shape.getTrait(Prelude.id("format"))?.toNode();
  if (formatNode?.isStringNode()) {
    target.format = STRING_FORMAT_MAP[formatNode.value] ?? formatNode.value;
  }

  const examples = exampleValues(shape);
  if (examples.length > 0) dialect.applyExamples(target, examples);
}
