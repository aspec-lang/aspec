import type { FromSourceLocation, ReadonlySignal, SourceLocation } from "@aspec-lang/aspec-utils";
import type { ShapeId } from "./id";
import type { Shape } from "./shape";

export class ShapeRef implements FromSourceLocation {
  public readonly id: ShapeId;
  public readonly source: SourceLocation;
  private readonly resolver: ReadonlySignal<Shape | undefined>;

  public constructor(id: ShapeId, resolver: ReadonlySignal<Shape | undefined>, source: SourceLocation) {
    this.id = id;
    this.resolver = resolver;
    this.source = source;
  }

  /**
   * Accès réactif à la Shape cible résolue (undefined si non encore résolue ou introuvable).
   */
  public get target(): Shape | undefined {
    return this.resolver.get();
  }

  public isResolved(): boolean {
    return this.resolver.get() !== undefined;
  }
}
