import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import { ShapeVisibility } from "../validation/visibility";
import type { ShapeId } from "./id";
import { OperationShape } from "./operation-shape";
import type { ShapeRef } from "./ref";
import { Shape } from "./shape";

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

  public override validate(): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    for (const opRef of this.operations) {
      const target = opRef.target;
      if (!target) {
        errors.push(
          new AspecValidationError(`Référence non résolue "${opRef.id.toString()}" (opération du service "${this.id.toString()}").`, {
            code: "UNRESOLVED_REFERENCE",
            location: opRef.source,
          }),
        );
        continue;
      }
      if (!ShapeVisibility.canReference(target, this.id.namespace)) {
        errors.push(
          new AspecValidationError(
            `La shape privée "${target.id.toString()}" (@private) ne peut pas être référencée depuis le namespace "${this.id.namespace}".`,
            { code: "PRIVATE_SHAPE_ACCESS", location: opRef.source },
          ),
        );
      }
      if (!(target instanceof OperationShape)) {
        errors.push(
          new AspecValidationError(
            `La shape "${target.id.toString()}" dans "operations" de "${this.id.toString()}" doit être une opération (reçu "${target.type}").`,
            { code: "INVALID_SERVICE_OPERATION_TARGET", location: opRef.source },
          ),
        );
      }
    }

    return errors;
  }
}
