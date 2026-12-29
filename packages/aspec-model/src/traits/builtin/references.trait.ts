import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude, type ModelSession } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { StructureShape, type Shape } from "../../shapes";
import { Trait } from "../trait";

export class ReferencesTrait extends Trait {
  public static readonly id = Prelude.id("references");
  public readonly id = ReferencesTrait.id;
  public readonly shapeRef: string;
  public readonly member?: string;
  private readonly rawNode: Node;

  public constructor(shapeRef: string, member: string | undefined, rawNode: Node, source: SourceLocation) {
    super(source);
    this.shapeRef = shapeRef;
    this.member = member;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): ReferencesTrait {
    if (!node.isObjectNode()) {
      return new ReferencesTrait("", undefined, node, source);
    }
    const shapeNode = node.getMember("shape");
    const memberNode = node.getMember("member");
    return new ReferencesTrait(shapeNode?.isStringNode() ? shapeNode.value : "", memberNode?.isStringNode() ? memberNode.value : undefined, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    const hostFile = target.source.file ?? "";
    const referencedShape = session.resolveInFile(hostFile, this.shapeRef);

    if (!(referencedShape instanceof StructureShape)) {
      return; // Déjà signalé par ReferenceTrait sur @references$shape
    }

    if (this.member !== undefined && !referencedShape.hasMember(this.member)) {
      throw new AspecValidationError(
        `Le membre "${this.member}" référencé par @references sur "${target.id.toString()}" n'existe pas dans "${referencedShape.id.toString()}".`,
        { code: "INVALID_REFERENCES_MEMBER", location: this.source },
      );
    }
  }
}
