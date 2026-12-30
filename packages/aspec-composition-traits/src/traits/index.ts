import { EnrichesTrait } from "./enriches.trait";
import { ExpandableTrait } from "./expandable.trait";
import { ExtensibleTrait } from "./extensible.trait";
import { LookupTrait } from "./lookup.trait";
import { ReferencesByTrait } from "./references-by.trait";
import { ReferencesEntityTrait } from "./references-entity.trait";

export * from "./enriches.trait";
export * from "./expandable.trait";
export * from "./extensible.trait";
export * from "./lookup.trait";
export * from "./references-by.trait";
export * from "./references-entity.trait";

export const traits = [LookupTrait, ReferencesEntityTrait, ReferencesByTrait, ExtensibleTrait, EnrichesTrait, ExpandableTrait];
