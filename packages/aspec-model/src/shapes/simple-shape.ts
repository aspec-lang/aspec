import type { SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import type { ShapeId } from "./id";
import { Shape } from "./shape";

export abstract class SimpleShape extends Shape {
  public constructor(id: ShapeId, traits?: Iterable<Trait>, source?: SourceLocation) {
    super(id, traits, source);
  }
}

export class StringShape extends SimpleShape {
  public readonly type = "string" as const;
}

export class IntegerShape extends SimpleShape {
  public readonly type = "integer" as const;
}

export class LongShape extends SimpleShape {
  public readonly type = "long" as const;
}

export class FloatShape extends SimpleShape {
  public readonly type = "float" as const;
}

export class DoubleShape extends SimpleShape {
  public readonly type = "double" as const;
}

export class BooleanShape extends SimpleShape {
  public readonly type = "boolean" as const;
}

export class TimestampShape extends SimpleShape {
  public readonly type = "timestamp" as const;
}

export class BlobShape extends SimpleShape {
  public readonly type = "blob" as const;
}

export class DocumentShape extends SimpleShape {
  public readonly type = "document" as const;
}
