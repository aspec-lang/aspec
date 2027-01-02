import { ListShape, type ServiceShape, type StructureShape } from "@aspec-lang/aspec-model";
import { BasePathTrait, HttpBindingResolver, type HttpOperationBinding } from "@aspec-lang/plugin-http";
import { ioOf, operationsOf } from "./api";
import { fail, type JavaContext } from "./context";
import { JavaFile, lowerFirst, q } from "./java-file";
import { jsonName } from "./model";
import { javaType } from "./types";

export function bindingsOf(service: ServiceShape): HttpOperationBinding[] {
  const base = service.getTrait(BasePathTrait)?.path ?? "";
  return operationsOf(service).flatMap((o) => HttpBindingResolver.resolveOperation(o, base) ?? []);
}

export function emitWebSupport(ctx: JavaContext): void {
  const pkg = `${ctx.base}.aspec.web`;

  const request = new JavaFile(pkg, "ApiRequest");
  const mapper = request.use("tools.jackson.databind.json.JsonMapper");
  const map = request.use("java.util.Map");
  const linked = request.use("java.util.LinkedHashMap");
  const component = request.use("org.springframework.stereotype.Component");
  request.use(`${ctx.base}.aspec.ApiException`);
  const validator = ctx.jakarta ? request.use("jakarta.validation.Validator") : "";
  const validate = ctx.jakarta
    ? `\n        var violations = validator.validate(input);
        if (!violations.isEmpty()) {
            throw new Invalid(violations.stream().map(v -> v.getPropertyPath() + " " + v.getMessage()).sorted().toList());
        }`
    : "";

  ctx.emit(
    request,
    `@${component}
public class ApiRequest {
    private final ${mapper} mapper;
${ctx.jakarta ? `    private final ${validator} validator;\n` : ""}
    public ApiRequest(${mapper} mapper${ctx.jakarta ? `, ${validator} validator` : ""}) {
        this.mapper = mapper;
${ctx.jakarta ? "        this.validator = validator;\n" : ""}    }

    /** Builds the input from the body, then the path, query and header values, which win. */
    public <T> T bind(Class<T> type, ${map}<String, Object> body, Object... pairs) {
        var values = new ${linked}<String, Object>();
        if (body != null) values.putAll(body);
        for (int i = 0; i < pairs.length; i += 2) {
            if (pairs[i + 1] != null) values.put((String) pairs[i], pairs[i + 1]);
        }
        T input;
        try {
            input = mapper.convertValue(values, type);
        } catch (RuntimeException e) {
            throw new Invalid("The request could not be read");
        }${validate}
        return input;
    }

    public static ${map}<String, Object> only(${map}<String, Object> body, String... names) {
        var kept = new ${linked}<String, Object>();
        for (String name : names) {
            if (body != null && body.containsKey(name)) kept.put(name, body.get(name));
        }
        return kept;
    }

    static final class Invalid extends ApiException {
        Invalid(Object details) {
            super(400, "INVALID_REQUEST", details);
        }
    }
}`,
  );

  const handler = new JavaFile(pkg, "ApiExceptionHandler");
  const advice = handler.use("org.springframework.web.bind.annotation.RestControllerAdvice");
  const onError = handler.use("org.springframework.web.bind.annotation.ExceptionHandler");
  const problem = handler.use("org.springframework.http.ProblemDetail");
  const exception = handler.use(`${ctx.base}.aspec.ApiException`);
  ctx.emit(
    handler,
    `@${advice}
public class ApiExceptionHandler {
    @${onError}(${exception}.class)
    ${problem} handle(${exception} error) {
        var problem = ${problem}.forStatus(error.status());
        problem.setTitle(error.code());
        problem.setProperty("code", error.code());
        problem.setProperty("details", error.details());
        return problem;
    }
}`,
  );
}

export function emitController(service: ServiceShape, ctx: JavaContext): void {
  const name = `${service.id.name}Controller`;
  const file = new JavaFile(`${ctx.base}.${ctx.module(service.id.namespace)}.web`, name);
  const web = (a: string) => file.use(`org.springframework.web.bind.annotation.${a}`);
  const api = file.use(`${ctx.base}.${ctx.module(service.id.namespace)}.api.${service.id.name}Operations`);
  const request = file.use(`${ctx.base}.aspec.web.ApiRequest`);
  const response = file.use("org.springframework.http.ResponseEntity");

  const methods = bindingsOf(service).map((binding) => {
    const { operation, inputBody, outputBody } = binding;
    if (binding.outputHeaders.length || binding.outputStatusMember || outputBody.kind === "member") {
      fail(`"${operation.id.toString()}": @httpHeader, @httpStatus and @httpBody on outputs are not supported yet.`, operation);
    }
    const input = ioOf(operation.input?.target as StructureShape | undefined);
    const output = ioOf(operation.output?.target as StructureShape | undefined);

    const args: string[] = [];
    const pairs: string[] = [];
    const add = (annotation: string, member: (typeof binding.pathParams)[number]["member"]) => {
      const variable = `p${args.length}`;
      const type =
        member.target.target instanceof ListShape || member.target.target?.id.name === "StringList" ? `${file.use("java.util.List")}<String>` : "String";
      args.push(`${annotation} ${type} ${variable}`);
      pairs.push(q(jsonName(member)), variable);
    };
    for (const p of binding.pathParams) add(`@${web("PathVariable")}(${q(p.wireName)})`, p.member);
    const queries = [
      ...binding.queryParams.map((p) => [p.wireName, p.member] as const),
      ...binding.filterParams.map((p) => [`filter[${p.wireName}]`, p.member] as const),
      ...binding.pageParams.map((p) => [`meta[${p.wireName}]`, p.member] as const),
    ];
    for (const [wire, member] of queries) add(`@${web("RequestParam")}(name = ${q(wire)}, required = false)`, member);
    for (const p of binding.headerParams) add(`@${web("RequestHeader")}(name = ${q(p.wireName)}, required = false)`, p.member);

    let body = "null";
    if (inputBody.kind === "member") {
      args.push(`@${web("RequestBody")}(required = false) Object body`);
      pairs.push(q(jsonName(inputBody.member)), "body");
    } else if (inputBody.kind !== "none") {
      args.push(`@${web("RequestBody")}(required = false) ${file.use("java.util.Map")}<String, Object> body`);
      body = inputBody.kind === "structure" ? "body" : `${request}.only(body, ${inputBody.members.map((m) => q(jsonName(m))).join(", ")})`;
    }

    const method = lowerFirst(operation.id.name);
    const result = output ? javaType(output, file, ctx, operation) : "Void";
    const lines: string[] = [];
    if (input) {
      const type = javaType(input, file, ctx, operation);
      lines.push(`        var input = requests.bind(${[`${type}.class`, body, ...pairs].join(", ")});`);
    }
    const call = `operations.${method}(${input ? "input" : ""})`;
    if (output) lines.push(`        return ${response}.status(${binding.successCode}).body(${call});`);
    else lines.push(`        ${call};`, `        return ${response}.status(${binding.successCode}).build();`);

    const verb = file.use("org.springframework.web.bind.annotation.RequestMethod");
    return `    @${web("RequestMapping")}(method = ${verb}.${binding.method.toUpperCase()}, path = ${q(binding.fullPath)})
    public ${response}<${result}> ${method}(${args.join(", ")}) {
${lines.join("\n")}
    }`;
  });

  ctx.emit(
    file,
    `@${web("RestController")}
public class ${name} {
    private final ${api} operations;
    private final ${request} requests;

    public ${name}(${api} operations, ${request} requests) {
        this.operations = operations;
        this.requests = requests;
    }

${methods.join("\n\n")}
}`,
  );
}
