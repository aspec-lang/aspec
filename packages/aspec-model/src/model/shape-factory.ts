import { AspecModelError, computed, type ReadonlySignal, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { ParsedInlineStructure, ParsedMember, ParsedShape, ParsedTrait } from "../parser";
import {
  BlobShape,
  BooleanShape,
  DocumentShape,
  DoubleShape,
  EnumShape,
  FloatShape,
  IntegerShape,
  ListShape,
  LongShape,
  MapShape,
  MemberShape,
  OperationShape,
  ServiceShape,
  ShapeId,
  ShapeRef,
  StringShape,
  StructureShape,
  TimestampShape,
  UnionShape,
  type EnumDefinition,
  type Shape,
} from "../shapes";
import type { Trait, TraitRegistry } from "../traits";
import type { ResolutionContext, ShapeResolver } from "./shape-resolver";

export class ShapeFactory {
  private readonly $shapes: ReadonlySignal<ReadonlyMap<string, Shape>>;
  private readonly $resolver: ShapeResolver;
  private readonly $traitRegistry: TraitRegistry;

  public constructor(shapesSignal: ReadonlySignal<ReadonlyMap<string, Shape>>, resolver: ShapeResolver, traitRegistry: TraitRegistry) {
    this.$shapes = shapesSignal;
    this.$resolver = resolver;
    this.$traitRegistry = traitRegistry;
  }

  public createTrait(input: ParsedTrait, ctx: ResolutionContext): Trait {
    const traitId = this.$resolver.resolveId(input.rawId, ctx);
    return this.$traitRegistry.instantiate(traitId, input.value, input.source);
  }

  public createTraits(inputs: readonly ParsedTrait[], ctx: ResolutionContext): Trait[] {
    return inputs.map((t) => this.createTrait(t, ctx));
  }

  public createRef(rawTarget: string, ctx: ResolutionContext, source: SourceLocation, targetSource: SourceLocation = source): ShapeRef {
    const targetId = this.$resolver.resolveId(rawTarget, ctx);
    const resolver = computed(() => this.$shapes.get().get(targetId.toString()));
    return new ShapeRef(targetId, resolver, targetSource);
  }

  public createMembers(containerId: ShapeId, members: readonly ParsedMember[], ctx: ResolutionContext): MemberShape[] {
    return members.map((m) => {
      const memberId = containerId.withMember(m.name);
      const ref = this.createRef(m.rawTarget, ctx, m.source, m.targetSource ?? m.source);
      const traits = this.createTraits(m.traits, ctx);
      return new MemberShape(memberId, ref, traits, m.source);
    });
  }

  public createInlineStructure(id: ShapeId, inline: ParsedInlineStructure, ctx: ResolutionContext): { structure: StructureShape; members: MemberShape[] } {
    const traits = this.createTraits(inline.traits, ctx);
    const members = this.createMembers(id, inline.members, ctx);
    const structure = new StructureShape(id, members, traits, inline.source, true);
    return { structure, members };
  }

  public createShapes(input: ParsedShape, ctx: ResolutionContext): Shape[] {
    const id = ShapeId.fromParts(ctx.namespace, input.name);
    const traits = this.createTraits(input.traits, ctx);

    switch (input.kind) {
      case "string":
        return [new StringShape(id, traits, input.source)];
      case "integer":
        return [new IntegerShape(id, traits, input.source)];
      case "long":
        return [new LongShape(id, traits, input.source)];
      case "float":
        return [new FloatShape(id, traits, input.source)];
      case "double":
        return [new DoubleShape(id, traits, input.source)];
      case "boolean":
        return [new BooleanShape(id, traits, input.source)];
      case "timestamp":
        return [new TimestampShape(id, traits, input.source)];
      case "blob":
        return [new BlobShape(id, traits, input.source)];
      case "document":
        return [new DocumentShape(id, traits, input.source)];

      case "structure": {
        const members = this.createMembers(id, input.members, ctx);
        return [new StructureShape(id, members, traits, input.source), ...members];
      }
      case "union": {
        const members = this.createMembers(id, input.members, ctx);
        return [new UnionShape(id, members, traits, input.source), ...members];
      }
      case "list": {
        const members = this.createMembers(id, input.members, ctx);
        return [new ListShape(id, members, traits, input.source), ...members];
      }
      case "map": {
        const members = this.createMembers(id, input.members, ctx);
        return [new MapShape(id, members, traits, input.source), ...members];
      }
      case "enum": {
        const entries: EnumDefinition[] = input.members.map((m) => ({
          name: m.name,
          value: m.value ?? m.name,
          traits: this.createTraits(m.traits, ctx),
          source: m.source,
        }));
        return [new EnumShape(id, entries, traits, input.source)];
      }
      case "operation": {
        const extraShapes: Shape[] = [];
        let inputRef: ShapeRef | undefined;
        let outputRef: ShapeRef | undefined;

        if (input.inlineInput) {
          const inId = ShapeId.fromParts(ctx.namespace, `${input.name}Input`);
          const built = this.createInlineStructure(inId, input.inlineInput, ctx);
          extraShapes.push(built.structure, ...built.members);
          const resolver = computed(() => this.$shapes.get().get(inId.toString()));
          inputRef = new ShapeRef(inId, resolver, input.inlineInput.source);
        } else {
          const rawIn = input.body.getMember("input");
          if (rawIn?.isStringNode()) {
            inputRef = this.createRef(rawIn.value, ctx, rawIn.source);
          }
        }

        if (input.inlineOutput) {
          const outId = ShapeId.fromParts(ctx.namespace, `${input.name}Output`);
          const built = this.createInlineStructure(outId, input.inlineOutput, ctx);
          extraShapes.push(built.structure, ...built.members);
          const resolver = computed(() => this.$shapes.get().get(outId.toString()));
          outputRef = new ShapeRef(outId, resolver, input.inlineOutput.source);
        } else {
          const rawOut = input.body.getMember("output");
          if (rawOut?.isStringNode()) {
            outputRef = this.createRef(rawOut.value, ctx, rawOut.source);
          }
        }

        const errorsNode = input.body.getMember("errors");
        const errorRefs: ShapeRef[] = [];
        if (errorsNode?.isArrayNode()) {
          for (const el of errorsNode.elements) {
            if (el.isStringNode()) {
              errorRefs.push(this.createRef(el.value, ctx, el.source));
            }
          }
        }

        const op = new OperationShape({
          id,
          input: inputRef,
          output: outputRef,
          errors: errorRefs,
          traits,
          source: input.source,
        });
        return [op, ...extraShapes];
      }
      case "service": {
        const versionNode = input.body.getMember("version");
        if (!versionNode || !versionNode.isStringNode()) {
          throw new AspecModelError(`Le service "${id.toString()}" doit définir une propriété "version" de type string.`, {
            code: "MISSING_SERVICE_VERSION",
            location: input.source,
          });
        }
        const opsNode = input.body.getMember("operations");
        const opRefs: ShapeRef[] = [];
        if (opsNode?.isArrayNode()) {
          for (const el of opsNode.elements) {
            if (el.isStringNode()) {
              opRefs.push(this.createRef(el.value, ctx, el.source));
            }
          }
        }
        return [
          new ServiceShape({
            id,
            version: versionNode.value,
            operations: opRefs,
            traits,
            source: input.source,
          }),
        ];
      }
    }
  }
}
