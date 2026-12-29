import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { OperationShape, StructureShape, type Shape } from "../../shapes";
import { Trait } from "../trait";

export class PaginatedTrait extends Trait {
  public static readonly id = Prelude.id("paginated");
  public readonly id = PaginatedTrait.id;
  public readonly inputToken: string;
  public readonly outputToken: string;
  public readonly pageSize?: string;
  public readonly items: string;
  private readonly rawNode: Node;

  public constructor(config: { inputToken: string; outputToken: string; pageSize?: string; items: string }, rawNode: Node, source: SourceLocation) {
    super(source);
    this.inputToken = config.inputToken;
    this.outputToken = config.outputToken;
    this.pageSize = config.pageSize;
    this.items = config.items;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): PaginatedTrait {
    if (!node.isObjectNode()) {
      return new PaginatedTrait({ inputToken: "", outputToken: "", items: "" }, node, source);
    }
    const str = (k: string) => {
      const m = node.getMember(k);
      return m?.isStringNode() ? m.value : undefined;
    };
    return new PaginatedTrait(
      {
        inputToken: str("inputToken") ?? "",
        outputToken: str("outputToken") ?? "",
        pageSize: str("pageSize"),
        items: str("items") ?? "",
      },
      node,
      source,
    );
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape): void {
    if (!(target instanceof OperationShape)) return;

    const inputShape = target.input?.target;
    if (!(inputShape instanceof StructureShape)) {
      throw new AspecValidationError(`L'opération "${target.id.toString()}" marquée @paginated doit définir une structure "input".`, {
        code: "MISSING_PAGINATION_INPUT",
        location: this.source,
      });
    }

    if (this.inputToken && !inputShape.hasMember(this.inputToken)) {
      throw new AspecValidationError(`Le membre inputToken "${this.inputToken}" de @paginated est introuvable dans "${inputShape.id.toString()}".`, {
        code: "INVALID_PAGINATION_MEMBER",
        location: this.source,
      });
    }

    if (this.pageSize !== undefined && !inputShape.hasMember(this.pageSize)) {
      throw new AspecValidationError(`Le membre pageSize "${this.pageSize}" de @paginated est introuvable dans "${inputShape.id.toString()}".`, {
        code: "INVALID_PAGINATION_MEMBER",
        location: this.source,
      });
    }

    const outputShape = target.output?.target;
    if (!(outputShape instanceof StructureShape)) {
      throw new AspecValidationError(`L'opération "${target.id.toString()}" marquée @paginated doit définir une structure "output".`, {
        code: "MISSING_PAGINATION_OUTPUT",
        location: this.source,
      });
    }

    if (this.outputToken && !outputShape.hasMember(this.outputToken)) {
      throw new AspecValidationError(`Le membre outputToken "${this.outputToken}" de @paginated est introuvable dans "${outputShape.id.toString()}".`, {
        code: "INVALID_PAGINATION_MEMBER",
        location: this.source,
      });
    }

    if (this.items && !outputShape.hasMember(this.items)) {
      throw new AspecValidationError(`Le membre items "${this.items}" de @paginated est introuvable dans "${outputShape.id.toString()}".`, {
        code: "INVALID_PAGINATION_MEMBER",
        location: this.source,
      });
    }
  }
}
