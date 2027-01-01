import type { SourceLocation } from "@aspec-lang/aspec-utils";
import type { CstNode, IToken } from "chevrotain";
import { ArrayNode, BooleanNode, NullNode, NumberNode, ObjectNode, StringNode, type Node } from "../../nodes";
import type {
  ParsedApply,
  ParsedControl,
  ParsedEnumMember,
  ParsedInlineStructure,
  ParsedMember,
  ParsedMetadata,
  ParsedModelFile,
  ParsedProperty,
  ParsedShape,
  ParsedShapeBody,
  ParsedTrait,
  ParsedUse,
  SimpleShapeKind,
} from "../ast";
import { aspecParser } from "../parser";
import { tokenLocation, unquoteString } from "./location";

const BaseAspecVisitor = aspecParser.getBaseCstVisitorConstructor();

type CstChildren = Record<string, (IToken | CstNode)[]>;

function firstTokenOf(node: CstNode): IToken {
  for (const children of Object.values(node.children)) {
    const first = children[0];
    if (!first) continue;
    return "image" in first ? first : firstTokenOf(first);
  }
  throw new Error("Empty CST node");
}

export class AspecAstVisitor extends BaseAspecVisitor {
  private readonly file?: string;

  public constructor(file?: string) {
    super();
    this.file = file;
    this.validateVisitor();
  }

  public identifierName(ctx: CstChildren): string {
    const first = Object.values(ctx)[0]![0] as IToken;
    return first.image;
  }

  public modelFile(ctx: CstChildren): ParsedModelFile {
    const controls = (ctx.controlStatement ?? []).map((n) => this.visit(n as CstNode) as ParsedControl);
    const nsNode = ctx.namespaceStatement![0] as CstNode;
    const namespace = this.visit(nsNode) as string;

    const metadata = (ctx.metadataStatement ?? []).map((n) => this.visit(n as CstNode) as ParsedMetadata);
    const uses = (ctx.useStatement ?? []).map((n) => this.visit(n as CstNode) as ParsedUse);
    const shapes = (ctx.shapeStatement ?? []).map((n) => this.visit(n as CstNode) as ParsedShape);
    const applies = (ctx.applyStatement ?? []).map((n) => this.visit(n as CstNode) as ParsedApply);

    return {
      controls,
      namespace,
      metadata,
      uses,
      shapes,
      applies,
      source: { file: this.file, line: 1, column: 1 },
    };
  }

  public namespaceName(ctx: CstChildren): string {
    const ids = (ctx.identifierName as CstNode[]).map((n) => this.visit(n) as string);
    return ids.join(".");
  }

  public shapeId(ctx: CstChildren): string {
    const ids = (ctx.identifierName as CstNode[]).map((n) => this.visit(n) as string);
    const hasHash = Boolean(ctx.Hash?.length);
    const hasDollar = Boolean(ctx.Dollar?.length);

    if (!hasHash && !hasDollar) {
      return ids[0]!;
    }
    if (!hasHash && hasDollar) {
      return `${ids[0]!}$${ids[1]!}`;
    }

    const member = hasDollar ? ids.pop()! : undefined;
    const shapeName = ids.pop()!;
    const ns = ids.join(".");
    return member ? `${ns}#${shapeName}$${member}` : `${ns}#${shapeName}`;
  }

  public metadataStatement(ctx: CstChildren): ParsedMetadata {
    const keyNode = ctx.objectKey![0] as CstNode;
    const keyTok = firstTokenOf(keyNode);
    const key = this.visit(keyNode) as string;
    const value = this.visit(ctx.nodeValue![0] as CstNode) as Node;
    return { key, value, source: tokenLocation(keyTok, this.file) };
  }

  public namespaceStatement(ctx: CstChildren): string {
    return this.visit(ctx.namespaceName![0] as CstNode) as string;
  }

  public useStatement(ctx: CstChildren): ParsedUse {
    const shapeIdNode = ctx.shapeId![0] as CstNode;
    const rawTarget = this.visit(shapeIdNode) as string;
    return { rawTarget, source: this.shapeIdLocation(shapeIdNode) };
  }

  public applyStatement(ctx: CstChildren): ParsedApply {
    const shapeIdNode = ctx.shapeId![0] as CstNode;
    const rawTarget = this.visit(shapeIdNode) as string;
    const traits = (ctx.trait ?? []).map((n) => this.visit(n as CstNode) as ParsedTrait);
    return { rawTarget, traits, source: this.shapeIdLocation(shapeIdNode) };
  }

  public trait(ctx: CstChildren): ParsedTrait {
    const atToken = ctx.At![0] as IToken;
    const shapeIdNode = ctx.shapeId![0] as CstNode;
    const rawId = this.visit(shapeIdNode) as string;
    const idLoc = this.shapeIdLocation(shapeIdNode);
    const source: SourceLocation = {
      file: this.file,
      line: atToken.startLine ?? 1,
      column: atToken.startColumn ?? 1,
      endLine: idLoc.endLine,
      endColumn: idLoc.endColumn,
    };

    let value: Node;
    if (ctx.traitObjectBody?.length) {
      value = this.visit(ctx.traitObjectBody[0] as CstNode) as ObjectNode;
    } else if (ctx.nodeValue?.length) {
      value = this.visit(ctx.nodeValue[0] as CstNode) as Node;
    } else {
      value = new ObjectNode([], source);
    }

    return { rawId, value, source };
  }

  public traitObjectBody(ctx: CstChildren): ObjectNode {
    const keys = ctx.objectKey as CstNode[];
    const values = ctx.nodeValue as CstNode[];
    const entries: [string, Node][] = [];

    for (let i = 0; i < keys.length; i++) {
      const k = this.visit(keys[i]!) as string;
      const v = this.visit(values[i]!) as Node;
      entries.push([k, v]);
    }

    const firstSource = entries[0]?.[1].source;
    return new ObjectNode(entries, firstSource);
  }

  public nodeValue(ctx: CstChildren): Node {
    if (ctx.StringLiteral?.length) {
      const tok = ctx.StringLiteral[0] as IToken;
      return new StringNode(unquoteString(tok.image), tokenLocation(tok, this.file));
    }
    if (ctx.NumberLiteral?.length) {
      const tok = ctx.NumberLiteral[0] as IToken;
      return new NumberNode(Number(tok.image), tokenLocation(tok, this.file));
    }
    if (ctx.True?.length) {
      const tok = ctx.True[0] as IToken;
      return new BooleanNode(true, tokenLocation(tok, this.file));
    }
    if (ctx.False?.length) {
      const tok = ctx.False[0] as IToken;
      return new BooleanNode(false, tokenLocation(tok, this.file));
    }
    if (ctx.Null?.length) {
      const tok = ctx.Null[0] as IToken;
      return new NullNode(tokenLocation(tok, this.file));
    }
    if (ctx.arrayNode?.length) {
      return this.visit(ctx.arrayNode[0] as CstNode) as ArrayNode;
    }
    if (ctx.objectNode?.length) {
      return this.visit(ctx.objectNode[0] as CstNode) as ObjectNode;
    }
    const shapeIdNode = ctx.shapeId![0] as CstNode;
    const rawId = this.visit(shapeIdNode) as string;
    const location = this.shapeIdLocation(shapeIdNode);

    // The lexer reads `true`, `false` and `null` as identifiers.
    if (rawId === "true" || rawId === "false") return new BooleanNode(rawId === "true", location);
    if (rawId === "null") return new NullNode(location);
    return new StringNode(rawId, location);
  }

  public arrayNode(ctx: CstChildren): ArrayNode {
    const lBracket = ctx.LBracket![0] as IToken;
    const elements = (ctx.nodeValue ?? []).map((n) => this.visit(n as CstNode) as Node);
    return new ArrayNode(elements, tokenLocation(lBracket, this.file));
  }

  public objectNode(ctx: CstChildren): ObjectNode {
    const lCurly = ctx.LCurly![0] as IToken;
    const keys = (ctx.objectKey ?? []) as CstNode[];
    const values = (ctx.nodeValue ?? []) as CstNode[];
    const entries: [string, Node][] = [];

    for (let i = 0; i < keys.length; i++) {
      const k = this.visit(keys[i]!) as string;
      const v = this.visit(values[i]!) as Node;
      entries.push([k, v]);
    }

    return new ObjectNode(entries, tokenLocation(lCurly, this.file));
  }

  public objectKey(ctx: CstChildren): string {
    if (ctx.identifierName?.length) {
      return this.visit(ctx.identifierName[0] as CstNode) as string;
    }
    if (ctx.StringLiteral?.length) {
      return unquoteString((ctx.StringLiteral[0] as IToken).image);
    }
    const boolOrNull = (ctx.True?.[0] ?? ctx.False?.[0] ?? ctx.Null?.[0]) as IToken;
    return boolOrNull.image;
  }

  public shapeStatement(ctx: CstChildren): ParsedShape {
    const traits = (ctx.trait ?? []).map((n) => this.visit(n as CstNode) as ParsedTrait);

    const shapeNode = (ctx.simpleShape?.[0] ??
      ctx.structureShape?.[0] ??
      ctx.unionShape?.[0] ??
      ctx.listShape?.[0] ??
      ctx.mapShape?.[0] ??
      ctx.enumShape?.[0] ??
      ctx.serviceShape?.[0] ??
      ctx.operationShape?.[0]) as CstNode;

    const baseShape = this.visit(shapeNode) as ParsedShapeBody;
    return { ...baseShape, traits } as ParsedShape;
  }

  public simpleShape(ctx: CstChildren): ParsedShapeBody {
    const nameNode = ctx.identifierName![0] as CstNode;
    const nameTok = firstTokenOf(nameNode);
    const name = this.visit(nameNode) as string;
    const typeTok = (ctx.StringType?.[0] ??
      ctx.IntegerType?.[0] ??
      ctx.LongType?.[0] ??
      ctx.FloatType?.[0] ??
      ctx.DoubleType?.[0] ??
      ctx.BooleanType?.[0] ??
      ctx.TimestampType?.[0] ??
      ctx.BlobType?.[0] ??
      ctx.DocumentType?.[0]) as IToken;

    return {
      kind: typeTok.image as SimpleShapeKind,
      name,
      source: tokenLocation(nameTok, this.file),
    };
  }

  public memberDeclaration(ctx: CstChildren): ParsedMember {
    const nameNode = ctx.identifierName![0] as CstNode;
    const nameTok = firstTokenOf(nameNode);
    const name = this.visit(nameNode) as string;
    const rawTarget = this.visit(ctx.shapeId![0] as CstNode) as string;
    const traits = (ctx.trait ?? []).map((n) => this.visit(n as CstNode) as ParsedTrait);

    return {
      name,
      rawTarget,
      traits,
      source: tokenLocation(nameTok, this.file),
      targetSource: this.shapeIdLocation(ctx.shapeId![0] as CstNode),
    };
  }

  private visitMemberContainer(kind: "structure" | "union" | "list" | "map", ctx: CstChildren): ParsedShapeBody {
    const nameNode = ctx.identifierName![0] as CstNode;
    const nameTok = firstTokenOf(nameNode);
    const name = this.visit(nameNode) as string;
    const members = (ctx.memberDeclaration ?? []).map((n) => this.visit(n as CstNode) as ParsedMember);

    return {
      kind,
      name,
      members,
      source: tokenLocation(nameTok, this.file),
    };
  }

  public structureShape(ctx: CstChildren) {
    return this.visitMemberContainer("structure", ctx);
  }

  public unionShape(ctx: CstChildren) {
    return this.visitMemberContainer("union", ctx);
  }

  public listShape(ctx: CstChildren) {
    return this.visitMemberContainer("list", ctx);
  }

  public mapShape(ctx: CstChildren) {
    return this.visitMemberContainer("map", ctx);
  }

  public enumMember(ctx: CstChildren): ParsedEnumMember {
    const nameNode = ctx.identifierName![0] as CstNode;
    const nameTok = firstTokenOf(nameNode);
    const name = this.visit(nameNode) as string;
    const traits = (ctx.trait ?? []).map((n) => this.visit(n as CstNode) as ParsedTrait);
    const value = ctx.StringLiteral?.length ? unquoteString((ctx.StringLiteral[0] as IToken).image) : undefined;
    return {
      name,
      value,
      traits,
      source: tokenLocation(nameTok, this.file),
    };
  }

  public enumShape(ctx: CstChildren): ParsedShapeBody {
    const nameNode = ctx.identifierName![0] as CstNode;
    const nameTok = firstTokenOf(nameNode);
    const name = this.visit(nameNode) as string;
    const members = (ctx.enumMember ?? []).map((n) => this.visit(n as CstNode) as ParsedEnumMember);
    return {
      kind: "enum",
      name,
      members,
      source: tokenLocation(nameTok, this.file),
    };
  }

  public serviceShape(ctx: CstChildren): ParsedShapeBody {
    const nameNode = ctx.identifierName![0] as CstNode;
    const nameTok = firstTokenOf(nameNode);
    const name = this.visit(nameNode) as string;
    const body = this.visit(ctx.objectNode![0] as CstNode) as ObjectNode;
    return {
      kind: "service",
      name,
      body,
      source: tokenLocation(nameTok, this.file),
      properties: this.properties(((ctx.objectNode![0] as CstNode).children.objectKey ?? []) as CstNode[]),
    };
  }

  public controlStatement(ctx: CstChildren): ParsedControl {
    const dollar = ctx.Dollar![0] as IToken;
    const key = this.visit(ctx.objectKey![0] as CstNode) as string;
    const value = this.visit(ctx.nodeValue![0] as CstNode) as Node;
    return { key, value, source: tokenLocation(dollar, this.file) };
  }

  public inlineStructure(ctx: CstChildren): ParsedInlineStructure {
    const lCurly = ctx.LCurly![0] as IToken;
    const traits = (ctx.trait ?? []).map((n) => this.visit(n as CstNode) as ParsedTrait);
    const members = (ctx.memberDeclaration ?? []).map((n) => this.visit(n as CstNode) as ParsedMember);
    return { members, traits, source: tokenLocation(lCurly, this.file) };
  }

  public operationProperty(ctx: CstChildren) {
    const key = this.visit(ctx.objectKey![0] as CstNode) as string;
    if (ctx.inlineStructure?.length) {
      return {
        key,
        inline: this.visit(ctx.inlineStructure[0] as CstNode) as ParsedInlineStructure,
      };
    }
    return {
      key,
      value: this.visit(ctx.nodeValue![0] as CstNode) as Node,
    };
  }

  public operationShape(ctx: CstChildren): ParsedShapeBody {
    const nameNode = ctx.identifierName![0] as CstNode;
    const nameTok = firstTokenOf(nameNode);
    const name = this.visit(nameNode) as string;
    const props = (ctx.operationProperty ?? []).map(
      (n) =>
        this.visit(n as CstNode) as {
          key: string;
          value?: Node;
          inline?: ParsedInlineStructure;
        },
    );
    const entries: [string, Node][] = [];
    let inlineInput: ParsedInlineStructure | undefined;
    let inlineOutput: ParsedInlineStructure | undefined;
    for (const prop of props) {
      if (prop.inline) {
        if (prop.key === "input") inlineInput = prop.inline;
        else if (prop.key === "output") inlineOutput = prop.inline;
      } else if (prop.value) {
        entries.push([prop.key, prop.value]);
      }
    }
    return {
      kind: "operation",
      name,
      body: new ObjectNode(entries, tokenLocation(nameTok, this.file)),
      inlineInput,
      inlineOutput,
      source: tokenLocation(nameTok, this.file),
      properties: this.properties((ctx.operationProperty ?? []).map((n) => (n as CstNode).children.objectKey![0] as CstNode)),
    };
  }

  private shapeIdLocation(node: CstNode): SourceLocation {
    const ids = node.children.identifierName as CstNode[];
    const first = firstTokenOf(ids[0]!);
    const last = firstTokenOf(ids[ids.length - 1]!);
    return {
      file: this.file,
      line: first.startLine ?? 1,
      column: first.startColumn ?? 1,
      endLine: last.endLine ?? last.startLine ?? 1,
      endColumn: (last.endColumn ?? last.startColumn ?? 1) + 1,
    };
  }

  private properties(keys: CstNode[]): ParsedProperty[] {
    return keys.map((key) => ({ name: this.visit(key) as string, source: tokenLocation(firstTokenOf(key), this.file) }));
  }
}
