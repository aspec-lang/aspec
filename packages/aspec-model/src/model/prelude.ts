/// <reference path="../types/assets.d.ts" />
import preludeSource from "../../resources/prelude.aspec" with { type: "text" };
import { ObjectNode } from "../nodes";
import {
  BlobShape,
  BooleanShape,
  DocumentShape,
  DoubleShape,
  FloatShape,
  IntegerShape,
  LongShape,
  ShapeId,
  StringShape,
  StructureShape,
  TimestampShape,
  type Shape,
} from "../shapes";
import { MetaTrait } from "../traits";

export class Prelude {
  private static readonly $namespace = "aspec.prelude";
  private static readonly $uri = "aspec-readonly://aspec/prelude.aspec";
  private static readonly $text: string = preludeSource;

  public static get namespace(): string {
    return this.$namespace;
  }

  public static get uri(): string {
    return this.$uri;
  }

  public static get text(): string {
    return this.$text;
  }

  public static id(name: string): ShapeId {
    return ShapeId.fromParts(this.namespace, name);
  }

  public static createShapes(): Shape[] {
    const traitDefId = this.id("trait");
    const makeMetaTrait = () => new MetaTrait(undefined, [], new ObjectNode(), { line: 0, column: 0 });

    const traitDef = new StructureShape(traitDefId, [], [makeMetaTrait()]);

    const builtInTraits = ["required", "readonly", "deprecated", "documentation", "sensitive", "idempotent", "error", "http"].map(
      (name) => new StructureShape(this.id(name), [], [makeMetaTrait()]),
    );

    return [
      traitDef,
      ...builtInTraits,
      new StringShape(this.id("String")),
      new IntegerShape(this.id("Integer")),
      new LongShape(this.id("Long")),
      new FloatShape(this.id("Float")),
      new DoubleShape(this.id("Double")),
      new BooleanShape(this.id("Boolean")),
      new TimestampShape(this.id("Timestamp")),
      new BlobShape(this.id("Blob")),
      new DocumentShape(this.id("Document")),
    ];
  }
}
