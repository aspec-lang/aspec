import { AspecModelError, AspecValidationError, signal, type FromSourceLocation, type SourceLocation, type WritableSignal } from "@aspec-lang/aspec-utils";
import type { Trait, TraitConstructor } from "../traits";
import type { ShapeId } from "./id";

export type ShapeType =
  | "string"
  | "integer"
  | "long"
  | "float"
  | "double"
  | "boolean"
  | "timestamp"
  | "blob"
  | "document"
  | "member"
  | "structure"
  | "union"
  | "list"
  | "map"
  | "enum"
  | "service"
  | "operation";

const UNKNOWN_SOURCE: SourceLocation = { line: 0, column: 0 };

export abstract class Shape implements FromSourceLocation {
  public abstract readonly type: ShapeType;
  public readonly id: ShapeId;
  public readonly source: SourceLocation;

  private readonly $traits: WritableSignal<ReadonlyMap<string, Trait>>;

  protected constructor(id: ShapeId, traits: Iterable<Trait> = [], source: SourceLocation = UNKNOWN_SOURCE) {
    this.id = id;
    this.source = source;
    this.$traits = signal(this.buildTraitMap(traits));
  }

  public validate(): readonly AspecValidationError[] {
    return [];
  }

  private buildTraitMap(traits: Iterable<Trait>): ReadonlyMap<string, Trait> {
    const map = new Map<string, Trait>();
    for (const trait of traits) {
      map.set(trait.id.toString(), trait);
    }
    return map;
  }

  /**
   * Lecture réactive de tous les traits appliqués à cette shape.
   */
  public get traits(): ReadonlyMap<string, Trait> {
    return this.$traits.get();
  }

  /**
   * Remplace les traits de la shape (notifie uniquement les observateurs de cette shape).
   */
  public setTraits(traits: Iterable<Trait>): void {
    this.$traits.set(this.buildTraitMap(traits));
  }

  public hasTrait(traitOrId: TraitConstructor | ShapeId | string): boolean {
    const key = this.resolveTraitKey(traitOrId);
    return this.$traits.get().has(key);
  }

  public getTrait<T extends Trait>(ctor: TraitConstructor<T>): T | undefined;
  public getTrait(id: ShapeId | string): Trait | undefined;
  public getTrait<T extends Trait>(traitOrId: TraitConstructor<T> | ShapeId | string): T | Trait | undefined {
    const key = this.resolveTraitKey(traitOrId);
    const found = this.$traits.get().get(key);
    if (!found) return undefined;

    if (this.isTraitConstructor(traitOrId)) {
      return found instanceof traitOrId ? found : undefined;
    }
    return found;
  }

  public expectTrait<T extends Trait>(ctor: TraitConstructor<T>): T;
  public expectTrait(id: ShapeId | string): Trait;
  public expectTrait<T extends Trait>(traitOrId: TraitConstructor<T> | ShapeId | string): T | Trait {
    const trait = this.getTrait(traitOrId as any);
    if (!trait) {
      const key = this.resolveTraitKey(traitOrId);
      throw new AspecModelError(`La shape "${this.id.toString()}" ne possède pas le trait "${key}".`, { code: "MISSING_TRAIT", location: this.source });
    }
    return trait;
  }

  private resolveTraitKey(traitOrId: TraitConstructor | ShapeId | string): string {
    if (typeof traitOrId === "string") return traitOrId;
    if (this.isTraitConstructor(traitOrId)) return traitOrId.id.toString();
    return traitOrId.toString();
  }

  private isTraitConstructor<T extends Trait>(val: TraitConstructor<T> | ShapeId | string): val is TraitConstructor<T> {
    return typeof val === "function" && "id" in val;
  }
}
