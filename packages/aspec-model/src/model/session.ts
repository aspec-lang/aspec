import { AspecModelError, batch, signal, type AspecValidationError, type WritableSignal } from "@aspec-lang/aspec-utils";
import type { Node } from "../nodes";
import { parseAspec, type ParsedModelFile } from "../parser";
import { MemberShape, ShapeId, type Shape } from "../shapes";
import { TraitRegistry, type Trait } from "../traits";
import { ControlStatementValidator } from "../validation/control.validator";
import { DuplicateMemberValidator } from "../validation/duplicate-member.validator";
import { DuplicateShapeValidator } from "../validation/duplicate-shape.validator";
import { MetadataValidator } from "../validation/metadata.validator";
import { NamespaceValidator } from "../validation/namespace.validator";
import { UseValidator } from "../validation/use.validator";
import { Prelude } from "./prelude";
import { ShapeFactory } from "./shape-factory";
import { ShapeResolver } from "./shape-resolver";
import { withDefaults } from "./default-trait";
import { inheritMember } from "./member-inheritance";

export type ShapeListener = (shape: Shape) => void;

export interface UpsertFileOptions {
  readonly readonly?: boolean;
  readonly content?: string;
}

export class ModelSession {
  public readonly traitRegistry: TraitRegistry;

  private readonly $readonlyFiles = new Set<string>();
  private readonly $readonlyContents = new Map<string, string>();
  private readonly $shapes: WritableSignal<ReadonlyMap<string, Shape>>;
  private readonly $baseTraits = new Map<string, readonly Trait[]>();
  private readonly $files = new Map<string, ParsedModelFile>();
  private readonly $fileShapes = new Map<string, Set<string>>();
  private readonly $fileEditions = new Map<string, string>();
  private readonly $fileControlErrors = new Map<string, readonly AspecValidationError[]>();
  private readonly $listeners = new Set<ShapeListener>();
  private readonly $resolver: ShapeResolver;
  private readonly $factory: ShapeFactory;

  public constructor(traitRegistry = new TraitRegistry(), options: { minimalPrelude?: boolean } = {}) {
    this.traitRegistry = traitRegistry;

    const initialMap = new Map<string, Shape>();
    if (options.minimalPrelude !== false) {
      for (const shape of Prelude.createShapes()) {
        const key = shape.id.toString();
        initialMap.set(key, shape);
        this.$baseTraits.set(key, [...shape.traits.values()]);
      }
    }

    this.$shapes = signal(initialMap);
    this.$resolver = new ShapeResolver(this.$shapes);
    this.$factory = new ShapeFactory(this.$shapes, this.$resolver, this.traitRegistry);
  }

  public get resolver(): ShapeResolver {
    return this.$resolver;
  }

  public getFiles(): ReadonlyMap<string, ParsedModelFile> {
    return this.$files;
  }

  public getMetadata(): ReadonlyMap<string, Node> {
    const merged = new Map<string, Node>();
    for (const file of this.$files.values()) {
      for (const meta of file.metadata) {
        if (!merged.has(meta.key)) {
          merged.set(meta.key, meta.value);
        }
      }
    }
    return merged;
  }

  public getFileEdition(fileId: string): string | undefined {
    return this.$fileEditions.get(fileId);
  }

  public getControlErrors(): readonly AspecValidationError[] {
    return [...this.$fileControlErrors.values()].flat();
  }

  public isReadonlyFile(fileId: string): boolean {
    return this.$readonlyFiles.has(fileId);
  }

  public getReadonlyContent(fileId: string): string | undefined {
    return this.$readonlyContents.get(fileId);
  }

  public onShapeUpdated(listener: ShapeListener): () => void {
    this.$listeners.add(listener);
    return () => {
      this.$listeners.delete(listener);
    };
  }

  public getShape(id: ShapeId | string): Shape | undefined {
    const key = typeof id === "string" ? id : id.toString();
    return this.$shapes.get().get(key);
  }

  public getAllShapes(): ReadonlyMap<string, Shape> {
    return this.$shapes.get();
  }

  public addSource(source: string, fileId: string, options: UpsertFileOptions = {}): ParsedModelFile {
    const parsed = parseAspec(source, fileId);
    this.upsertFile(fileId, parsed, {
      readonly: options.readonly,
      content: options.content ?? (options.readonly ? source : undefined),
    });
    return parsed;
  }

  public upsertFile(fileId: string, file: ParsedModelFile, options: UpsertFileOptions = {}): void {
    if (this.$readonlyFiles.has(fileId)) {
      throw new AspecModelError(`System file "${fileId}" is locked as read-only and cannot be modified.`, {
        code: "READONLY_SOURCE_FILE",
        location: file.source,
      });
    }

    const controlResult = ControlStatementValidator.validateAndExtractEdition(file);
    const namespaceErrors = NamespaceValidator.validate(file, {
      isSystemFile: Boolean(options.readonly),
    });
    const metadataErrors = MetadataValidator.validateFile(file);
    const useErrors = UseValidator.validateFile(file);
    const duplicateShapeErrors = DuplicateShapeValidator.validateFile(file);
    const duplicateMemberErrors = DuplicateMemberValidator.validateFile(file);

    this.$fileEditions.set(fileId, controlResult.edition);
    this.$fileControlErrors.set(fileId, [
      ...controlResult.errors,
      ...namespaceErrors,
      ...metadataErrors,
      ...useErrors,
      ...duplicateShapeErrors,
      ...duplicateMemberErrors,
    ]);

    this.$files.set(fileId, file);
    if (options.readonly) {
      this.$readonlyFiles.add(fileId);
      if (options.content !== undefined) {
        this.$readonlyContents.set(fileId, options.content);
      }
    }
    this.rebuildIncremental(fileId);
  }

  public removeFile(fileId: string): void {
    if (this.$readonlyFiles.has(fileId)) {
      throw new AspecModelError(`System file "${fileId}" is locked as read-only and cannot be deleted.`, {
        code: "READONLY_SOURCE_FILE",
      });
    }
    if (!this.$files.has(fileId)) return;
    this.$files.delete(fileId);
    this.$fileEditions.delete(fileId);
    this.$fileControlErrors.delete(fileId);
    this.rebuildIncremental(fileId);
  }

  public resolveInFile(fileId: string, rawName: string): Shape | undefined {
    const file = this.$files.get(fileId);
    if (!file) {
      return this.getShape(rawName);
    }
    const ctx = this.$resolver.createContext(fileId, file, this.$fileShapes.get(fileId));
    return this.$resolver.resolveShape(rawName, ctx);
  }

  public getFileContextInfo(fileId: string): { namespace?: string; importedIds: Set<string> } {
    const file = this.$files.get(fileId);
    const importedIds = new Set<string>();
    if (!file) {
      return { importedIds };
    }
    for (const u of file.uses) {
      importedIds.add(u.rawTarget);
    }
    return { namespace: file.namespace, importedIds };
  }

  private rebuildIncremental(changedFileId: string): void {
    const updatedShapes = new Map<string, Shape>();

    batch(() => {
      const nextShapes = new Map(this.$shapes.get());

      // 1. Nettoyer les anciennes shapes issues du fichier modifié
      const previousIds = this.$fileShapes.get(changedFileId);
      if (previousIds) {
        for (const id of previousIds) {
          nextShapes.delete(id);
          this.$baseTraits.delete(id);
        }
      }

      // 2. Instancier les shapes du fichier modifié
      const currentFile = this.$files.get(changedFileId);
      const newFileShapeIds = new Set<string>();

      if (currentFile) {
        for (const s of currentFile.shapes) {
          newFileShapeIds.add(ShapeId.fromParts(currentFile.namespace, s.name).toString());
          if (s.kind === "operation") {
            if (s.inlineInput) {
              newFileShapeIds.add(ShapeId.fromParts(currentFile.namespace, `${s.name}Input`).toString());
            }
            if (s.inlineOutput) {
              newFileShapeIds.add(ShapeId.fromParts(currentFile.namespace, `${s.name}Output`).toString());
            }
          }
        }

        const ctx = this.$resolver.createContext(changedFileId, currentFile, newFileShapeIds);

        for (const shapeInput of currentFile.shapes) {
          for (const shape of this.$factory.createShapes(shapeInput, ctx)) {
            const key = shape.id.toString();
            nextShapes.set(key, shape);
            this.$baseTraits.set(key, [...shape.traits.values()]);
            newFileShapeIds.add(key);
            updatedShapes.set(key, shape);
          }
        }
      }

      this.$fileShapes.set(changedFileId, newFileShapeIds);
      this.$shapes.set(nextShapes);

      // 3. Restaurer les traits de base des shapes modifiables avant de rejouer les `apply`
      for (const [key, shape] of nextShapes) {
        const targetFile = shape.source.file;
        if (targetFile && this.$readonlyFiles.has(targetFile)) continue;
        if (shape instanceof MemberShape) shape.retarget(shape.declaredTarget);
        const base = this.$baseTraits.get(key);
        if (base) {
          shape.setTraits(base);
        }
      }

      // 4. Re-appliquer les statements `apply` de tous les fichiers (uniquement sur cibles non verrouillées)
      for (const [fId, f] of this.$files) {
        const isSystemFile = this.$readonlyFiles.has(fId);
        const ctx = this.$resolver.createContext(fId, f, this.$fileShapes.get(fId));
        for (const applyStmt of f.applies) {
          const targetId = this.$resolver.resolveId(applyStmt.rawTarget, ctx);
          const targetShape = nextShapes.get(targetId.toString());
          if (!targetShape) continue;

          const targetFile = targetShape.source.file;
          if (!isSystemFile && targetFile && this.$readonlyFiles.has(targetFile)) continue;

          const merged = new Map(targetShape.traits);
          for (const tInput of applyStmt.traits) {
            const trait = this.$factory.createTrait(tInput, ctx);
            merged.set(trait.id.toString(), trait);
          }
          targetShape.setTraits(merged.values());
          updatedShapes.set(targetShape.id.toString(), targetShape);
        }
      }

      for (const shape of nextShapes.values()) {
        if (!(shape instanceof MemberShape) || (shape.source.file && this.$readonlyFiles.has(shape.source.file))) continue;
        if (inheritMember(shape, this.$shapes)) updatedShapes.set(shape.id.toString(), shape);
      }

      // 4 bis. Compléter les traits avec les `@default` de leur définition
      for (const shape of nextShapes.values()) {
        if (shape.source.file && this.$readonlyFiles.has(shape.source.file)) continue;

        let changed = false;
        const traits = [...shape.traits.values()].map((trait) => {
          const node = trait.toNode();
          const filled = withDefaults(node, nextShapes.get(trait.id.toString()), nextShapes);
          if (filled === node) return trait;

          changed = true;
          return this.traitRegistry.instantiate(trait.id, filled, trait.source);
        });

        if (changed) {
          shape.setTraits(traits);
          updatedShapes.set(shape.id.toString(), shape);
        }
      }
    });

    // 5. Notifier les observateurs uniquement pour les shapes créées ou modifiées
    for (const shape of updatedShapes.values()) {
      for (const listener of this.$listeners) {
        listener(shape);
      }
    }
  }
}
