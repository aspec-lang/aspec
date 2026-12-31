import { OperationShape, PaginatedTrait, ServiceShape, StructureShape, type MemberShape } from "@aspec-lang/aspec-model";
import {
  BasePathTrait,
  FilterableTrait,
  HttpBodyTrait,
  HttpErrorTrait,
  HttpHeaderTrait,
  HttpPathTrait,
  HttpQueryTrait,
  HttpStatusTrait,
  HttpTrait,
  type HttpMethodValue,
} from "../traits";

export interface HttpNamedParameter {
  readonly member: MemberShape;
  readonly wireName: string;
}

export type HttpBodyMode =
  | { readonly kind: "none" }
  | { readonly kind: "member"; readonly member: MemberShape }
  | { readonly kind: "structure"; readonly structure: StructureShape }
  | { readonly kind: "fields"; readonly members: readonly MemberShape[] };

export interface HttpErrorBinding {
  readonly errorShape: StructureShape;
  readonly statusCode: number;
  readonly code: string;
  readonly category: string;
}

export interface HttpOperationBinding {
  readonly operation: OperationShape;
  readonly method: HttpMethodValue;
  readonly path: string;
  readonly fullPath: string;
  readonly successCode: number;
  readonly pathParams: readonly HttpNamedParameter[];
  readonly queryParams: readonly HttpNamedParameter[];
  readonly headerParams: readonly HttpNamedParameter[];
  readonly inputBody: HttpBodyMode;
  readonly outputHeaders: readonly HttpNamedParameter[];
  readonly outputBody: HttpBodyMode;
  readonly outputStatusMember?: MemberShape;
  readonly errors: readonly HttpErrorBinding[];
  readonly filterParams: readonly HttpNamedParameter[];
  readonly pageParams: readonly HttpNamedParameter[];
}

const BODYLESS_METHODS = new Set<HttpMethodValue>(["get", "head", "delete"]);

const CATEGORY_TO_HTTP_STATUS: Record<string, number> = {
  cancelled: 499,
  unknown: 500,
  invalidArgument: 400,
  deadlineExceeded: 504,
  notFound: 404,
  alreadyExists: 409,
  permissionDenied: 403,
  unauthenticated: 401,
  resourceExhausted: 429,
  failedPrecondition: 400,
  aborted: 409,
  outOfRange: 400,
  unimplemented: 501,
  internal: 500,
  unavailable: 503,
  dataLoss: 500,
};

function joinPaths(basePath: string, opPath: string): string {
  const cleanBase = basePath.endsWith("/") ? basePath.slice(0, -1) : basePath;
  const cleanOp = opPath.startsWith("/") ? opPath : `/${opPath}`;
  if (!cleanBase || cleanBase === "/") return cleanOp;
  return `${cleanBase}${cleanOp}`;
}

export class HttpBindingResolver {
  private constructor() {}

  public static resolveError(errorShape: StructureShape): HttpErrorBinding {
    const errorTraitNode = errorShape.getTrait("aspec.prelude#error")?.toNode();
    let category = "unknown";
    let code = errorShape.id.name;

    if (errorTraitNode?.isObjectNode()) {
      const catNode = errorTraitNode.getMember("category");
      if (catNode?.isStringNode()) category = catNode.value;

      const codeNode = errorTraitNode.getMember("code");
      if (codeNode?.isStringNode() && codeNode.value.trim().length > 0) {
        code = codeNode.value;
      }
    }

    const httpErrorTrait = errorShape.getTrait(HttpErrorTrait);
    const statusCode = httpErrorTrait?.statusCode ?? CATEGORY_TO_HTTP_STATUS[category] ?? 500;

    return { errorShape, statusCode, code, category };
  }

  public static resolveOperation(operation: OperationShape, basePath = ""): HttpOperationBinding | undefined {
    const httpTrait = operation.getTrait(HttpTrait);
    if (!httpTrait) return undefined;

    const pathParams: HttpNamedParameter[] = [];
    const queryParams: HttpNamedParameter[] = [];
    const headerParams: HttpNamedParameter[] = [];
    const unannotatedInputMembers: MemberShape[] = [];
    const filterParams: HttpNamedParameter[] = [];
    const pageParams: HttpNamedParameter[] = [];
    const paginated = operation.getTrait(PaginatedTrait);
    let explicitInputBody: MemberShape | undefined;

    const inputShape = operation.input?.target;
    if (inputShape?.type === "structure") {
      const inStruct = inputShape as StructureShape;
      const hasFilters = [...inStruct.members.values()].some((m) => m.hasTrait(FilterableTrait));
      for (const member of inStruct.members.values()) {
        if (member.hasTrait(FilterableTrait)) {
          filterParams.push({ member, wireName: member.memberName });
          continue;
        }
        if (hasFilters && member.memberName === paginated?.inputToken) {
          pageParams.push({ member, wireName: "pageToken" });
          continue;
        }
        if (hasFilters && member.memberName === paginated?.pageSize) {
          pageParams.push({ member, wireName: "pageSize" });
          continue;
        }

        const pathTrait = member.getTrait(HttpPathTrait);

        if (pathTrait) {
          pathParams.push({ member, wireName: pathTrait.name ?? member.memberName });
          continue;
        }
        const queryTrait = member.getTrait(HttpQueryTrait);
        if (queryTrait) {
          queryParams.push({ member, wireName: queryTrait.name ?? member.memberName });
          continue;
        }
        const headerTrait = member.getTrait(HttpHeaderTrait);
        if (headerTrait) {
          headerParams.push({ member, wireName: headerTrait.name ?? member.memberName });
          continue;
        }
        if (member.hasTrait(HttpBodyTrait)) {
          explicitInputBody = member;
          continue;
        }
        unannotatedInputMembers.push(member);
      }
    }

    let inputBody: HttpBodyMode = { kind: "none" };
    if (explicitInputBody) {
      inputBody = { kind: "member", member: explicitInputBody };
    } else if (BODYLESS_METHODS.has(httpTrait.method)) {
      for (const member of unannotatedInputMembers) {
        queryParams.push({ member, wireName: member.memberName });
      }
    } else if (unannotatedInputMembers.length > 0) {
      if (
        inputShape?.type === "structure" &&
        !(inputShape as StructureShape).isInline &&
        pathParams.length === 0 &&
        queryParams.length === 0 &&
        headerParams.length === 0 &&
        filterParams.length === 0
      ) {
        inputBody = { kind: "structure", structure: inputShape as StructureShape };
      } else {
        inputBody = { kind: "fields", members: Object.freeze([...unannotatedInputMembers]) };
      }
    }

    const outputHeaders: HttpNamedParameter[] = [];
    const remainingOutputMembers: MemberShape[] = [];
    let explicitOutputBody: MemberShape | undefined;
    let outputStatusMember: MemberShape | undefined;

    const outputShape = operation.output?.target;
    if (outputShape?.type === "structure") {
      const outStruct = outputShape as StructureShape;
      for (const member of outStruct.members.values()) {
        const headerTrait = member.getTrait(HttpHeaderTrait);
        if (headerTrait) {
          outputHeaders.push({ member, wireName: headerTrait.name ?? member.memberName });
          continue;
        }
        if (member.hasTrait(HttpStatusTrait)) {
          outputStatusMember = member;
          continue;
        }
        if (member.hasTrait(HttpBodyTrait)) {
          explicitOutputBody = member;
          continue;
        }
        remainingOutputMembers.push(member);
      }
    }

    let outputBody: HttpBodyMode = { kind: "none" };
    if (explicitOutputBody) {
      outputBody = { kind: "member", member: explicitOutputBody };
    } else if (remainingOutputMembers.length > 0) {
      if (outputShape?.type === "structure" && !(outputShape as StructureShape).isInline && outputHeaders.length === 0 && outputStatusMember === undefined) {
        outputBody = { kind: "structure", structure: outputShape as StructureShape };
      } else {
        outputBody = { kind: "fields", members: Object.freeze([...remainingOutputMembers]) };
      }
    }

    const errors: HttpErrorBinding[] = [];
    for (const errRef of operation.errors) {
      const target = errRef.target;
      if (target?.type === "structure") {
        errors.push(this.resolveError(target as StructureShape));
      }
    }

    return {
      operation,
      method: httpTrait.method,
      path: httpTrait.path,
      fullPath: joinPaths(basePath, httpTrait.path),
      successCode: httpTrait.code,
      pathParams: Object.freeze(pathParams),
      queryParams: Object.freeze(queryParams),
      headerParams: Object.freeze(headerParams),
      inputBody,
      outputHeaders: Object.freeze(outputHeaders),
      outputBody,
      outputStatusMember,
      errors: Object.freeze(errors),
      filterParams: Object.freeze(filterParams),
      pageParams: Object.freeze(pageParams),
    };
  }

  public static resolveService(service: ServiceShape): readonly HttpOperationBinding[] {
    const basePath = service.getTrait(BasePathTrait)?.path ?? "";
    const bindings: HttpOperationBinding[] = [];

    for (const opRef of service.operations) {
      const op = opRef.target;
      if (op?.type === "operation") {
        const resolved = this.resolveOperation(op as OperationShape, basePath);
        if (resolved) {
          bindings.push(resolved);
        }
      }
    }

    return Object.freeze(bindings);
  }
}
