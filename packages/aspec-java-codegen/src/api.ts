import type { OperationShape, ServiceShape, StructureShape } from "@aspec-lang/aspec-model";
import { HttpBindingResolver } from "@aspec-lang/plugin-http";
import { fail, identifier, type JavaContext } from "./context";
import { JavaFile, lowerFirst, q } from "./java-file";
import { javaType } from "./types";

export const exceptionName = (shape: StructureShape) => `${shape.id.name.replace(/(Error|Exception)$/, "")}Exception`;

export const operationsOf = (service: ServiceShape) =>
  service.operations.map((r) => r.target as OperationShape).filter((o) => !o.hasTrait("aspec.prelude#subscribe"));

export const ioOf = (shape: StructureShape | undefined) => (shape && shape.id.toString() !== "aspec.prelude#Unit" ? shape : undefined);

export function emitApiException(ctx: JavaContext): void {
  ctx.emit(
    new JavaFile(`${ctx.base}.aspec`, "ApiException"),
    `public abstract class ApiException extends RuntimeException {
    private final int status;
    private final String code;
    private final transient Object details;

    protected ApiException(int status, String code, Object details) {
        super(code);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }

    public Object details() {
        return details;
    }
}`,
  );
}

export function emitException(shape: StructureShape, ctx: JavaContext): void {
  const name = exceptionName(shape);
  const file = new JavaFile(ctx.packageOf(shape), name);
  const { statusCode, code } = HttpBindingResolver.resolveError(shape);
  const base = file.use(`${ctx.base}.aspec.ApiException`);
  const details = file.use(ctx.fqcn(shape));

  ctx.emit(
    file,
    `public class ${name} extends ${base} {\n    public ${name}(${details} details) {\n        super(${statusCode}, ${q(code)}, details);\n    }\n}`,
  );
}

export function emitOperations(service: ServiceShape, ctx: JavaContext): void {
  const name = `${service.id.name}Operations`;
  const file = new JavaFile(`${ctx.base}.${ctx.module(service.id.namespace)}.api`, name);

  const methods = operationsOf(service).map((operation) => {
    const input = ioOf(operation.input?.target as StructureShape | undefined);
    const output = ioOf(operation.output?.target as StructureShape | undefined);
    for (const io of [input, output]) {
      if ([...(io?.members.values() ?? [])].some((m) => m.hasTrait("aspec.prelude#streaming"))) {
        fail(`"${operation.id.toString()}": streaming is not supported by the Java generator.`, operation);
      }
    }
    const errors = operation.errors.map((e) => {
      const shape = e.target as StructureShape;
      return `     * @throws ${file.use(`${ctx.packageOf(shape)}.${exceptionName(shape)}`)}\n`;
    });
    const doc = errors.length ? `    /**\n${errors.join("")}     */\n` : "";
    const result = output ? javaType(output, file, ctx, operation) : "void";
    const args = input ? `${javaType(input, file, ctx, operation)} input` : "";
    return `${doc}    ${result} ${identifier(lowerFirst(operation.id.name), operation)}(${args});`;
  });

  ctx.emit(file, `public interface ${name} {\n${methods.join("\n\n")}\n}`);
}
