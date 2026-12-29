import {
    AggregateShape,
    EnumShape,
    Prelude,
    ShapeVisibility,
    type DocumentInfo,
    type LocalShape,
    type ModelSession,
    type Shape,
    type ShapeType,
    type TraitUse,
} from "@aspec-lang/aspec-model";

export const TRAIT_ID = Prelude.id("trait").toString();
export const ERROR_ID = Prelude.id("error").toString();
export const PRIVATE_ID = Prelude.id("private").toString();

export interface ShapeInfo {
  readonly id: string;
  readonly namespace: string;
  readonly name: string;
  readonly kind: ShapeType;
  readonly traits: Set<string>;
  readonly members: Map<string, string>;
  readonly enumValues: string[];
  selector?: string;
}

export type ShapeFilter = (shape: ShapeInfo) => boolean;

const NOT_DATA: ReadonlySet<ShapeType> = new Set(["member", "service", "operation"]);
export const isDataShape: ShapeFilter = (s) => !NOT_DATA.has(s.kind) && !s.traits.has(TRAIT_ID);
export const isMapKey: ShapeFilter = (s) => isDataShape(s) && (s.kind === "string" || s.kind === "enum");
export const isStructure: ShapeFilter = (s) => s.kind === "structure" && !s.traits.has(TRAIT_ID);
export const isOperation: ShapeFilter = (s) => s.kind === "operation";

export class CompletionCatalog {
  public readonly namespace: string;
  public readonly imports = new Map<string, string>();
  private readonly $shapes = new Map<string, ShapeInfo>();

  public constructor(session: ModelSession, fileId: string, document: DocumentInfo) {
    this.namespace = document.namespace ?? "";
    for (const { target } of document.uses) {
      if (target.includes("#")) {
        this.imports.set(target.slice(target.indexOf("#") + 1), target);
      }
    }

    for (const shape of session.getAllShapes().values()) {
      if (shape.type === "member" || shape.source.file === fileId) continue;
      if (!ShapeVisibility.canReference(shape, this.namespace)) continue;
      this.add(this.fromSession(shape));
    }
    this.addLocal(document);
  }

  public all(): IterableIterator<ShapeInfo> {
    return this.$shapes.values();
  }

  public candidates(filter: ShapeFilter): ShapeInfo[] {
    return [...this.$shapes.values()].filter((s) => filter(s) && this.isVisible(s));
  }

  public get(id: string | undefined): ShapeInfo | undefined {
    return id ? this.$shapes.get(id.split("$")[0]!) : undefined;
  }

  public resolve(raw: string): string {
    const base = raw.split("$")[0]!;
    if (base.includes("#")) return base;
    const local = `${this.namespace}#${base}`;
    if (this.$shapes.has(local)) return local;
    const imported = this.imports.get(base);
    if (imported) return imported;
    const prelude = `${Prelude.namespace}#${base}`;
    return this.$shapes.has(prelude) ? prelude : local;
  }

  private isVisible(shape: ShapeInfo): boolean {
    if (shape.namespace === this.namespace) return true;
    if (shape.traits.has(PRIVATE_ID)) return false;
    const fallback = `${shape.namespace}#private`;
    return !(shape.traits.has(fallback) && !this.$shapes.has(fallback));
  }

  private add(info: ShapeInfo): void {
    this.$shapes.set(info.id, info);
  }

  private fromSession(shape: Shape): ShapeInfo {
    const info: ShapeInfo = {
      id: shape.id.toString(),
      namespace: shape.id.namespace,
      name: shape.id.name,
      kind: shape.type,
      traits: new Set(shape.traits.keys()),
      members: new Map(),
      enumValues: [],
    };
    if (shape instanceof AggregateShape) {
      for (const member of shape.members.values()) {
        info.members.set(member.memberName, member.target.id.toString());
      }
    }
    if (shape instanceof EnumShape) {
      for (const entry of shape.entries.values()) {
        info.enumValues.push(entry.value);
      }
    }
    const node = shape.getTrait(TRAIT_ID)?.toNode();
    if (node?.isObjectNode()) {
      const selector = node.getMember("selector");
      if (selector?.isStringNode()) info.selector = selector.value;
    }
    return info;
  }

  private addLocal(document: DocumentInfo): void {
    const locals: [LocalShape, ShapeInfo][] = document.shapes.map((local) => {
      const info: ShapeInfo = {
        id: `${this.namespace}#${local.name}`,
        namespace: this.namespace,
        name: local.name,
        kind: local.kind,
        traits: new Set(),
        members: new Map(),
        enumValues: [...local.enumValues],
      };
      this.add(info);
      return [local, info];
    });

    for (const [local, info] of locals) {
      this.applyTraits(info, local.traits);
      for (const member of local.members) {
        info.members.set(member.name, member.target ? this.resolve(member.target) : "");
      }
    }
    for (const apply of document.applies) {
      const target = this.get(this.resolve(apply.target));
      if (target) this.applyTraits(target, apply.traits);
    }
  }

  private applyTraits(info: ShapeInfo, traits: readonly TraitUse[]): void {
    for (const trait of traits) {
      const id = this.resolve(trait.name);
      info.traits.add(id);
      if (id === TRAIT_ID && trait.selector) info.selector = trait.selector;
    }
  }
}
