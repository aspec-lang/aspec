import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import type { ShapeId } from "./id";
import { Shape } from "./shape";

export interface EnumDefinition {
  readonly name: string;
  readonly value: string;
  readonly traits: readonly Trait[];
  readonly source: SourceLocation;
}

export class EnumShape extends Shape {
  public readonly type = "enum" as const;
  public readonly entries: ReadonlyMap<string, EnumDefinition>;

  public constructor(id: ShapeId, entries: Iterable<EnumDefinition> = [], traits?: Iterable<Trait>, source?: SourceLocation) {
    super(id, traits, source);
    const map = new Map<string, EnumDefinition>();
    for (const entry of entries) {
      map.set(entry.name, entry);
    }
    this.entries = map;
  }

  public override validate(): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];

    if (this.entries.size === 0) {
      errors.push(
        new AspecValidationError(`L'énumération "${this.id.toString()}" doit déclarer au moins une valeur.`, {
          code: "EMPTY_ENUM",
          location: this.source,
        }),
      );
      return errors;
    }

    const seenValues = new Set<string>();
    for (const entry of this.entries.values()) {
      if (seenValues.has(entry.value)) {
        errors.push(
          new AspecValidationError(`La valeur d'énumération "${entry.value}" est dupliquée dans "${this.id.toString()}".`, {
            code: "DUPLICATE_ENUM_VALUE",
            location: entry.source,
          }),
        );
      } else {
        seenValues.add(entry.value);
      }
    }

    return errors;
  }
}
