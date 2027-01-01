import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { ShapeVisibility } from "../validation/visibility";
import { duplicateRefs } from "./duplicate-refs";
import type { ShapeId } from "./id";
import type { ShapeRef } from "./ref";
import { Shape } from "./shape";
import { StructureShape } from "./structure-shape";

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

  public override validate(): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    const checkIoRef = (ref: ShapeRef | undefined, role: "input" | "output") => {
      if (!ref) return;
      const target = ref.target;
      if (!target) {
        errors.push(
          new AspecValidationError(`Unresolved reference "${ref.id.toString()}" (${role} of "${this.id.toString()}").`, {
            code: "UNRESOLVED_REFERENCE",
            location: ref.source,
          }),
        );
        return;
      }
      if (!ShapeVisibility.canReference(target, this.id.namespace)) {
        errors.push(
          new AspecValidationError(`Private shape "${target.id.toString()}" (@private) cannot be referenced from namespace "${this.id.namespace}".`, {
            code: "PRIVATE_SHAPE_ACCESS",
            location: ref.source,
          }),
        );
      }
      if (!(target instanceof StructureShape)) {
        errors.push(
          new AspecValidationError(`Property "${role}" of operation "${this.id.toString()}" must target a structure (got "${target.type}").`, {
            code: "INVALID_OPERATION_IO_TARGET",
            location: ref.source,
          }),
        );
      }
    };

    checkIoRef(this.input, "input");
    checkIoRef(this.output, "output");

    for (const errRef of this.errors) {
      const target = errRef.target;
      if (!target) {
        errors.push(
          new AspecValidationError(`Unresolved reference "${errRef.id.toString()}" (error of "${this.id.toString()}").`, {
            code: "UNRESOLVED_REFERENCE",
            location: errRef.source,
          }),
        );
        continue;
      }
      if (!ShapeVisibility.canReference(target, this.id.namespace)) {
        errors.push(
          new AspecValidationError(`Private shape "${target.id.toString()}" (@private) cannot be referenced from namespace "${this.id.namespace}".`, {
            code: "PRIVATE_SHAPE_ACCESS",
            location: errRef.source,
          }),
        );
      }
      if (!(target instanceof StructureShape) || !target.hasTrait("aspec.prelude#error")) {
        errors.push(
          new AspecValidationError(`Shape "${target.id.toString()}" in "errors" of "${this.id.toString()}" must be a structure marked with "@error".`, {
            code: "INVALID_OPERATION_ERROR_TARGET",
            location: errRef.source,
          }),
        );
      }
    }

    errors.push(...duplicateRefs(this.errors, "errors", this.id));
    return errors;
  }
}
