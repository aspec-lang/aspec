import type { ReadonlySignal } from "@aspec-lang/aspec-utils";
import type { ParsedModelFile } from "../parser";
import { ShapeId, type Shape } from "../shapes";
import { Prelude } from "./prelude";

export interface ResolutionContext {
  readonly fileId: string;
  readonly namespace: string;
  readonly localShapeIds: Set<string>;
  readonly useMap: ReadonlyMap<string, ShapeId>;
}

export class ShapeResolver {
  private readonly $shapes: ReadonlySignal<ReadonlyMap<string, Shape>>;

  public constructor(shapesSignal: ReadonlySignal<ReadonlyMap<string, Shape>>) {
    this.$shapes = shapesSignal;
  }

  public createContext(fileId: string, file: ParsedModelFile, precomputedLocalIds?: Iterable<string>): ResolutionContext {
    const useMap = new Map<string, ShapeId>();
    for (const u of file.uses) {
      const id = ShapeId.from(u.rawTarget);
      useMap.set(id.name, id);
    }
    return {
      fileId,
      namespace: file.namespace,
      localShapeIds: new Set(precomputedLocalIds),
      useMap,
    };
  }

  /**
   * Règle de résolution hiérarchique :
   * 1. ID absolu (contient #)
   * 2. Fichier courant
   * 3. Namespace courant (tous fichiers)
   * 4. Imports `use` du fichier
   * 5. Prelude (`aspec.prelude`)
   */
  public resolveId(rawTarget: string, ctx: ResolutionContext): ShapeId {
    if (rawTarget.includes("#")) {
      return ShapeId.from(rawTarget);
    }

    const dollarIdx = rawTarget.indexOf("$");
    const baseName = dollarIdx === -1 ? rawTarget : rawTarget.slice(0, dollarIdx);
    const member = dollarIdx === -1 ? undefined : rawTarget.slice(dollarIdx + 1);

    const sameNsId = ShapeId.fromParts(ctx.namespace, baseName, member);
    const baseKey = sameNsId.withoutMember().toString();

    // 1. Fichier courant
    if (ctx.localShapeIds.has(baseKey)) {
      return sameNsId;
    }

    // 2. Namespace courant dans le registre global
    if (this.$shapes.get().has(baseKey)) {
      return sameNsId;
    }

    // 3. Imports `use`
    const imported = ctx.useMap.get(baseName);
    if (imported) {
      return member ? imported.withMember(member) : imported;
    }

    // 4. Prelude
    const preludeCandidate = ShapeId.fromParts(Prelude.namespace, baseName, member);
    if (this.$shapes.get().has(preludeCandidate.withoutMember().toString())) {
      return preludeCandidate;
    }

    // Repli sur le namespace courant (sera détecté comme non résolu à la validation)
    return sameNsId;
  }

  public resolveShape(rawTarget: string, ctx: ResolutionContext): Shape | undefined {
    try {
      const id = this.resolveId(rawTarget, ctx);
      return this.$shapes.get().get(id.toString());
    } catch {
      return undefined;
    }
  }
}
