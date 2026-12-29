import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Node, NumberNode, ObjectNode, Prelude, ShapeId, StringNode, Trait } from "@aspec-lang/aspec-model";

abstract class NamedBindingTrait extends Trait {
  public readonly name?: string;
  private readonly rawNode: Node;

  public constructor(name: string | undefined, rawNode: Node, source: SourceLocation) {
    super(source);
    this.name = name;
    this.rawNode = rawNode;
  }

  protected static extractName(node: Node): string | undefined {
    if (!node.isObjectNode()) return undefined;
    const m = node.getMember("name");
    return m?.isStringNode() ? m.value : undefined;
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }
}

export class HttpPathTrait extends NamedBindingTrait {
  public static readonly id = ShapeId.from("aspec.http", "httpPath");
  public readonly id = HttpPathTrait.id;

  public static fromNode(node: Node, source: SourceLocation): HttpPathTrait {
    return new HttpPathTrait(NamedBindingTrait.extractName(node), node, source);
  }
}

export class HttpQueryTrait extends NamedBindingTrait {
  public static readonly id = ShapeId.from("aspec.http","httpQuery");
  public readonly id = HttpQueryTrait.id;

  public static fromNode(node: Node, source: SourceLocation): HttpQueryTrait {
    return new HttpQueryTrait(NamedBindingTrait.extractName(node), node, source);
  }
}

export class HttpHeaderTrait extends NamedBindingTrait {
  public static readonly id = ShapeId.from("aspec.http","httpHeader");
  public readonly id = HttpHeaderTrait.id;

  public static fromNode(node: Node, source: SourceLocation): HttpHeaderTrait {
    return new HttpHeaderTrait(NamedBindingTrait.extractName(node), node, source);
  }
}

export class HttpBodyTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.http","httpBody");
  public readonly id = HttpBodyTrait.id;

  public constructor(source: SourceLocation) {
    super(source);
  }

  public static fromNode(_node: Node, source: SourceLocation): HttpBodyTrait {
    return new HttpBodyTrait(source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }
}

export class HttpStatusTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.http","httpStatus");
  public readonly id = HttpStatusTrait.id;

  public constructor(source: SourceLocation) {
    super(source);
  }

  public static fromNode(_node: Node, source: SourceLocation): HttpStatusTrait {
    return new HttpStatusTrait(source);
  }

  public override toNode(): Node {
    return new ObjectNode([], this.source);
  }
}

export class HttpErrorTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.http","httpError");
  public readonly id = HttpErrorTrait.id;
  public readonly statusCode: number;

  public constructor(statusCode: number, source: SourceLocation) {
    super(source);
    this.statusCode = statusCode;
  }

  public static fromNode(node: Node, source: SourceLocation): HttpErrorTrait {
    return new HttpErrorTrait(node.isNumberNode() ? node.value : 500, source);
  }

  public override toNode(): Node {
    return new NumberNode(this.statusCode, this.source);
  }
}

export class BasePathTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.http","basePath");
  public readonly id = BasePathTrait.id;
  public readonly path: string;

  public constructor(path: string, source: SourceLocation) {
    super(source);
    this.path = path;
  }

  public static fromNode(node: Node, source: SourceLocation): BasePathTrait {
    return new BasePathTrait(node.isStringNode() ? node.value : "", source);
  }

  public override toNode(): Node {
    return new StringNode(this.path, this.source);
  }
}
