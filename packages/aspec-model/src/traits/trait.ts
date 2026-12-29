import type { FromSourceLocation, SourceLocation } from "@aspec-lang/aspec-utils";
import type { ModelSession } from "../model";
import type { Node } from "../nodes";
import type { Shape, ShapeId } from "../shapes";

export interface TraitValueContext {
  /** Nom du trait racine en cours d'évaluation (ex: "myTrait") */
  readonly traitName: string;
  /** Chemin courant dans la valeur (ex: "str" ou "nested.items[0]") */
  readonly path: string;
  /** Localisation de l'objet parent (utile pour signaler une propriété manquante) */
  readonly containerLocation: SourceLocation;
  /** La shape qui porte ce trait (ex: MemberShape `myTrait$str`) */
  readonly targetShape: Shape;

  /** La shape de l'utilisateur sur laquelle le trait racine est appliqué */
  readonly hostShape: Shape;
  
  readonly session: ModelSession;
}

export abstract class Trait implements FromSourceLocation {
  public abstract readonly id: ShapeId;
  public readonly source: SourceLocation;

  protected constructor(source: SourceLocation) {
    this.source = source;
  }

  public abstract toNode(): Node;

  /**
   * 1. Validation appliquée lorsque ce trait est posé sur une Shape du modèle.
   */
  public validateShape?(target: Shape, session: ModelSession): void;

  /**
   * 2. Validation appliquée lorsqu'une valeur concrète (`Node` ou `undefined`)
   *    passe par un membre ou un type portant ce trait.
   *    Garanti structurellement conforme au type attendu avant l'appel.
   */
  public validateValue?(value: Node | undefined, context: TraitValueContext): void;
}

export interface TraitConstructor<T extends Trait = Trait> {
  new (...args: any[]): T;
  readonly id: ShapeId;
  fromNode(node: Node, source: SourceLocation): T;
}
