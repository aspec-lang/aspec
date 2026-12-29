import type { SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import type { ShapeId } from "./id";
import type { ShapeRef } from "./ref";
import { Shape } from "./shape";

export interface OperationShapeOptions {
  readonly id: ShapeId;
  readonly input?: ShapeRef;
  readonly output?: ShapeRef;
  readonly errors?: readonly ShapeRef[];
  readonly traits?: Iterable<Trait>;
  readonly source?: SourceLocation;
}

export class OperationShape extends Shape {
  public readonly type = "operation" as const;
  public readonly input?: ShapeRef;
  public readonly output?: ShapeRef;
  public readonly errors: readonly ShapeRef[];

  public constructor(options: OperationShapeOptions) {
    super(options.id, options.traits, options.source);
    this.input = options.input;
    this.output = options.output;
    this.errors = Object.freeze([...(options.errors ?? [])]);
  }
}

export interface ServiceShapeOptions {
  readonly id: ShapeId;
  readonly version: string;
  readonly operations?: readonly ShapeRef[];
  readonly traits?: Iterable<Trait>;
  readonly source?: SourceLocation;
}

export class ServiceShape extends Shape {
  public readonly type = "service" as const;
  public readonly version: string;
  public readonly operations: readonly ShapeRef[];

  public constructor(options: ServiceShapeOptions) {
    super(options.id, options.traits, options.source);
    this.version = options.version;
    this.operations = Object.freeze([...(options.operations ?? [])]);
  }
}
