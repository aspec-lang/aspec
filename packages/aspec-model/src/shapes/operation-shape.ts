import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { ShapeVisibility } from "../validation/visibility";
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
          new AspecValidationError(`Référence non résolue "${ref.id.toString()}" (${role} de "${this.id.toString()}").`, {
            code: "UNRESOLVED_REFERENCE",
            location: ref.source,
          }),
        );
        return;
      }
      if (!ShapeVisibility.canReference(target, this.id.namespace)) {
        errors.push(
          new AspecValidationError(
            `La shape privée "${target.id.toString()}" (@private) ne peut pas être référencée depuis le namespace "${this.id.namespace}".`,
            { code: "PRIVATE_SHAPE_ACCESS", location: ref.source },
          ),
        );
      }
      if (!(target instanceof StructureShape)) {
        errors.push(
          new AspecValidationError(`La propriété "${role}" de l'opération "${this.id.toString()}" doit cibler une structure (reçu "${target.type}").`, {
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
          new AspecValidationError(`Référence non résolue "${errRef.id.toString()}" (erreur de "${this.id.toString()}").`, {
            code: "UNRESOLVED_REFERENCE",
            location: errRef.source,
          }),
        );
        continue;
      }
      if (!ShapeVisibility.canReference(target, this.id.namespace)) {
        errors.push(
          new AspecValidationError(
            `La shape privée "${target.id.toString()}" (@private) ne peut pas être référencée depuis le namespace "${this.id.namespace}".`,
            { code: "PRIVATE_SHAPE_ACCESS", location: errRef.source },
          ),
        );
      }
      if (!(target instanceof StructureShape) || !target.hasTrait("aspec.prelude#error")) {
        errors.push(
          new AspecValidationError(
            `La shape "${target.id.toString()}" dans "errors" de "${this.id.toString()}" doit être une structure marquée avec "@error".`,
            { code: "INVALID_OPERATION_ERROR_TARGET", location: errRef.source },
          ),
        );
      }
    }

    return errors;
  }
}
