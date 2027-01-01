import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { ShapeVisibility } from "../validation/visibility";
import { duplicateRefs } from "./duplicate-refs";
import type { ShapeId } from "./id";
import { OperationShape } from "./operation-shape";
import type { ShapeRef } from "./ref";
import { Shape } from "./shape";
import { StructureShape } from "./structure-shape";

export interface ServiceShapeOptions {
  readonly id: ShapeId;
  readonly version: string;
  readonly operations?: readonly ShapeRef[];
  readonly traits?: Iterable<Trait>;
  readonly source?: SourceLocation;
  readonly events?: readonly ShapeRef[];
}

export class ServiceShape extends Shape {
  public readonly type = "service" as const;
  public readonly version: string;
  public readonly operations: readonly ShapeRef[];
  public readonly events: readonly ShapeRef[];

  public constructor(options: ServiceShapeOptions) {
    super(options.id, options.traits, options.source);
    this.version = options.version;
    this.operations = Object.freeze([...(options.operations ?? [])]);
    this.events = Object.freeze([...(options.events ?? [])]);
  }

  public override validate(): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    for (const opRef of this.operations) {
      const target = opRef.target;
      if (!target) {
        errors.push(
          new AspecValidationError(`Unresolved reference "${opRef.id.toString()}" (operation of service "${this.id.toString()}").`, {
            code: "UNRESOLVED_REFERENCE",
            location: opRef.source,
          }),
        );
        continue;
      }
      if (!ShapeVisibility.canReference(target, this.id.namespace)) {
        errors.push(
          new AspecValidationError(`Private shape "${target.id.toString()}" (@private) cannot be referenced from namespace "${this.id.namespace}".`, {
            code: "PRIVATE_SHAPE_ACCESS",
            location: opRef.source,
          }),
        );
      }
      if (!(target instanceof OperationShape)) {
        errors.push(
          new AspecValidationError(`Shape "${target.id.toString()}" in "operations" of "${this.id.toString()}" must be an operation (got "${target.type}").`, {
            code: "INVALID_SERVICE_OPERATION_TARGET",
            location: opRef.source,
          }),
        );
      }
    }

    for (const ref of this.events) {
      const target = ref.target;
      if (!target) {
        errors.push(
          new AspecValidationError(`Unresolved reference "${ref.id.toString()}" (event of service "${this.id.toString()}").`, {
            code: "UNRESOLVED_REFERENCE",
            location: ref.source,
          }),
        );
        continue;
      }
      if (!ShapeVisibility.canReference(target, this.id.namespace)) {
        errors.push(
          new AspecValidationError(`Private shape "${target.id.toString()}" cannot be referenced from "${this.id.namespace}".`, {
            code: "PRIVATE_SHAPE_ACCESS",
            location: ref.source,
          }),
        );
      }
      if (!(target instanceof StructureShape) || !target.hasTrait("aspec.prelude#event")) {
        errors.push(
          new AspecValidationError(`"${target.id.toString()}" in "events" must be a structure marked with "@event".`, {
            code: "INVALID_SERVICE_EVENT_TARGET",
            location: ref.source,
          }),
        );
      }
    }
    errors.push(...duplicateRefs(this.operations, "operations", this.id), ...duplicateRefs(this.events, "events", this.id));

    return errors;
  }
}
