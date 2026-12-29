import type { Shape } from "../shapes";
import { PrivateTrait } from "../traits";

export class ShapeVisibility {
  private constructor() {}

  public static isPrivate(shape: Shape): boolean {
    return shape.hasTrait(PrivateTrait);
  }

  public static canReference(target: Shape, fromNamespace: string): boolean {
    if (!this.isPrivate(target)) {
      return true;
    }
    return target.id.namespace === fromNamespace;
  }
}
