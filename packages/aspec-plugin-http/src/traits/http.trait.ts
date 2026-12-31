import { MemberShape, ModelSession, Node, ObjectNode, OperationShape, PaginatedTrait, RequiredTrait, Shape, ShapeId, StructureShape, Trait } from "@aspec-lang/aspec-model";
import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { HttpBodyTrait, HttpHeaderTrait, HttpPathTrait, HttpQueryTrait } from "./http-bindings.traits";
import { FilterableTrait } from "./http-extras.traits";

export type HttpMethodValue = "get" | "head" | "post" | "put" | "patch" | "delete" | "options";

export class HttpTrait extends Trait {
  public static readonly id = ShapeId.from("aspec.http", "http");
  public readonly id = HttpTrait.id;
  public readonly method: HttpMethodValue;
  public readonly path: string;
  public readonly code: number;
  private readonly rawNode: Node;

  public constructor(method: HttpMethodValue, path: string, code: number, rawNode: Node, source: SourceLocation) {
    super(source);
    this.method = method;
    this.path = path;
    this.code = code;
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): HttpTrait {
    if (!node.isObjectNode()) {
      return new HttpTrait("get", "/", 200, node, source);
    }

    const methodNode = node.getMember("method");
    const pathNode = node.getMember("path");
    const codeNode = node.getMember("code");

    const method = (methodNode?.isStringNode() ? methodNode.value : "get") as HttpMethodValue;
    const path = pathNode?.isStringNode() ? pathNode.value : "";
    const code = codeNode?.isNumberNode() ? codeNode.value : 200;

    return new HttpTrait(method, path, code, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public extractPathLabels(): string[] {
    if (!this.path.startsWith("/")) {
      throw new AspecValidationError(`The HTTP path "${this.path}" in @http must start with "/".`, { code: "INVALID_HTTP_PATH", location: this.source });
    }

    if (this.path.includes("?")) {
      throw new AspecValidationError(`The HTTP path "${this.path}" must not contain "?" (use @httpQuery on input members).`, {
        code: "INVALID_HTTP_PATH",
        location: this.source,
      });
    }

    const labels: string[] = [];
    const seen = new Set<string>();
    let cursor = 0;

    while (cursor < this.path.length) {
      const open = this.path.indexOf("{", cursor);
      const close = this.path.indexOf("}", cursor);

      if (close !== -1 && (open === -1 || close < open)) {
        throw new AspecValidationError(`Unexpected closing brace "}" in HTTP path "${this.path}".`, {
          code: "INVALID_HTTP_PATH",
          location: this.source,
        });
      }

      if (open === -1) break;

      if (close === -1) {
        throw new AspecValidationError(`Unclosed opening brace "{" in HTTP path "${this.path}".`, {
          code: "INVALID_HTTP_PATH",
          location: this.source,
        });
      }

      const rawLabel = this.path.slice(open + 1, close).trim();
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawLabel)) {
        throw new AspecValidationError(`Invalid path parameter "{${rawLabel}}" in "${this.path}".`, {
          code: "INVALID_HTTP_PATH",
          location: this.source,
        });
      }

      if (seen.has(rawLabel)) {
        throw new AspecValidationError(`Duplicate path parameter "{${rawLabel}}" in "${this.path}".`, {
          code: "DUPLICATE_HTTP_PATH_LABEL",
          location: this.source,
        });
      }

      seen.add(rawLabel);
      labels.push(rawLabel);
      cursor = close + 1;
    }

    return labels;
  }

  public override validateShape(target: Shape, _session: ModelSession): void {
    if (target.type !== "operation") return;
    const operation = target as OperationShape;

    if (!Number.isInteger(this.code) || this.code < 100 || this.code > 599) {
      throw new AspecValidationError(
        `Invalid HTTP status code (${this.code}) in @http on "${operation.id.toString()}". Expected an integer between 100 and 599.`,
        { code: "INVALID_HTTP_STATUS", location: this.source },
      );
    }

    const pathLabels = this.extractPathLabels();
    const inputShape = operation.input?.target;
    const outputShape = operation.output?.target;

    const boundPathMembers = new Map<string, MemberShape>();
    let inputBodyCount = 0;

    if (inputShape?.type === "structure") {
      const inStruct = inputShape as StructureShape;
      for (const member of inStruct.members.values()) {
        const pathTrait = member.getTrait(HttpPathTrait);
        if (pathTrait) {
          const effectiveName = pathTrait.name ?? member.memberName;
          boundPathMembers.set(effectiveName, member);

          if (!member.hasTrait(RequiredTrait)) {
            throw new AspecValidationError(`Member "${member.id.toString()}" marked @httpPath must also have "@required".`, {
              code: "HTTP_PATH_MEMBER_NOT_REQUIRED",
              location: member.source,
            });
          }
        }

        if (member.hasTrait(HttpBodyTrait)) {
          inputBodyCount++;
          if (inputBodyCount > 1) {
            throw new AspecValidationError(`Only one member of "${inStruct.id.toString()}" can have "@httpBody".`, {
              code: "MULTIPLE_HTTP_BODY_MEMBERS",
              location: member.source,
            });
          }
        }
      }

      this.validateFilters(operation, [...inStruct.members.values()]);
    }

    for (const label of pathLabels) {
      if (!boundPathMembers.has(label)) {
        throw new AspecValidationError(
          `Path parameter "{${label}}" of "${this.path}" is not bound to any @httpPath member in the input of "${operation.id.toString()}".`,
          { code: "UNBOUND_HTTP_PATH_LABEL", location: this.source },
        );
      }
    }

    const labelSet = new Set(pathLabels);
    for (const [label, member] of boundPathMembers) {
      if (!labelSet.has(label)) {
        throw new AspecValidationError(`Member "${member.id.toString()}" has @httpPath("${label}"), but "{${label}}" is missing from path "${this.path}".`, {
          code: "ORPHAN_HTTP_PATH_MEMBER",
          location: member.source,
        });
      }
    }

    if (outputShape?.type === "structure") {
      const outStruct = outputShape as StructureShape;
      let outputBodyCount = 0;
      for (const member of outStruct.members.values()) {
        if (member.hasTrait(HttpBodyTrait)) {
          outputBodyCount++;
          if (outputBodyCount > 1) {
            throw new AspecValidationError(`Only one member of "${outStruct.id.toString()}" can have "@httpBody".`, {
              code: "MULTIPLE_HTTP_BODY_MEMBERS",
              location: member.source,
            });
          }
        }
      }
    }
  }

  private validateFilters(operation: OperationShape, members: readonly MemberShape[]): void {
    if (!members.some((m) => m.hasTrait(FilterableTrait))) return;

    const fail = (reason: string, location: SourceLocation): never => {
      throw new AspecValidationError(`Invalid filters on "${operation.id.toString()}": ${reason}.`, { code: "INVALID_FILTER", location });
    };

    const paginated = operation.getTrait(PaginatedTrait);
    if (!paginated) fail("@filterable requires @paginated on the operation", this.source);

    for (const member of members) {
      const isPage = member.memberName === paginated?.inputToken || member.memberName === paginated?.pageSize;
      const bound = [HttpPathTrait, HttpQueryTrait, HttpHeaderTrait, HttpBodyTrait].some((t) => member.hasTrait(t));

      if (isPage && (bound || member.hasTrait(FilterableTrait))) fail(`pagination member "${member.memberName}" cannot have another binding`, member.source);
      if (member.hasTrait(HttpBodyTrait)) fail("@httpBody cannot be used with @filterable", member.source);
      if (!isPage && !member.hasTrait(FilterableTrait) && ["filter", "meta"].includes(member.memberName)) {
        fail(`"${member.memberName}" is a reserved member name`, member.source);
      }
    }
  }
}
