import type { TraitRegistry } from "../trait-registry";
import { DefaultTrait } from "./default.trait";
import { EntityTrait } from "./entity.trait";
import { EventTrait, PublishesTrait } from "./event.trait";
import { ExamplesTrait, ExampleTrait } from "./example.trait";
import { FieldTrait } from "./field.trait";
import { LengthTrait } from "./length.trait";
import { MetaTrait } from "./meta.trait";
import { PaginatedTrait } from "./paginated.trait";
import { PatternTrait } from "./pattern.trait";
import { PrecisionTrait } from "./precision.trait";
import { PrivateTrait } from "./private.trait";
import { RangeTrait } from "./range.trait";
import { ReferenceTrait } from "./reference.trait";
import { ReferencesTrait } from "./references.trait";
import { RequiredTrait } from "./required.trait";
import { ReservedTrait } from "./reserved.trait";
import { UniqueItemsTrait } from "./unique-items.trait";

export * from "./default.trait";
export * from "./entity.trait";
export * from "./event.trait";
export * from "./field.trait";
export * from "./length.trait";
export * from "./meta.trait";
export * from "./paginated.trait";
export * from "./pattern.trait";
export * from "./precision.trait";
export * from "./private.trait";
export * from "./range.trait";
export * from "./reference.trait";
export * from "./references.trait";
export * from "./required.trait";
export * from "./reserved.trait";
export * from "./unique-items.trait";

export function registerBuiltinTraits(registry: TraitRegistry): void {
  registry
    .register(MetaTrait)
    .register(RequiredTrait)
    .register(DefaultTrait)
    .register(EntityTrait)
    .register(EventTrait)
    .register(PublishesTrait)
    .register(ExampleTrait)
    .register(ExamplesTrait)
    .register(LengthTrait)
    .register(RangeTrait)
    .register(PrecisionTrait)
    .register(PatternTrait)
    .register(UniqueItemsTrait)
    .register(PrivateTrait)
    .register(ReferenceTrait)
    .register(ReferencesTrait)
    .register(PaginatedTrait)
    .register(FieldTrait)
    .register(ReservedTrait);
}
