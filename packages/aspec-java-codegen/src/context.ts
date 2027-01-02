import type { CodegenContext } from "@aspec-lang/aspec-codegen";
import type { Shape } from "@aspec-lang/aspec-model";
import { AspecValidationError } from "@aspec-lang/aspec-utils";
import type { JavaFile } from "./java-file";

export interface JavaOptions extends Record<string, unknown> {
  readonly basePackage: string;
  readonly target: "java" | "spring-boot" | "spring-modulith";
  readonly validation: "jakarta" | "value-objects" | "hybrid";
  readonly output: string;
  readonly modules?: Readonly<Record<string, unknown>>;
}

const RESERVED = new Set(
  (
    "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for " +
    "goto if implements import instanceof int interface long native new package private protected public return short static strictfp " +
    "super switch synchronized this throw throws transient try void volatile while true false null _ " +
    "clone finalize getClass hashCode notify notifyAll toString wait"
  ).split(" "),
);

export function fail(message: string, shape: Shape): never {
  throw new AspecValidationError(message, { code: "JAVA_UNSUPPORTED", location: shape.source });
}

export function identifier(name: string, shape: Shape): string {
  return RESERVED.has(name) ? fail(`"${name}" is reserved in Java (${shape.id.toString()}).`, shape) : name;
}

export class JavaContext {
  public readonly spring: boolean;
  public readonly modulith: boolean;
  public readonly jakarta: boolean;
  public readonly base: string;
  private readonly written = new Set<string>();

  public constructor(private readonly codegen: CodegenContext<JavaOptions>) {
    const { target, validation, basePackage } = codegen.options;
    this.spring = target !== "java";
    this.modulith = target === "spring-modulith";
    this.jakarta = validation !== "value-objects";
    this.base = basePackage;
  }

  public get valueObjects(): boolean {
    return this.codegen.options.validation !== "jakarta";
  }

  /** "baali.catalog.v1" -> "catalog", unless overridden by the "modules" option. */
  public module(namespace: string): string {
    const custom = this.codegen.options.modules?.[namespace];
    if (typeof custom === "string") return custom;
    return namespace
      .split(".")
      .filter((s) => !/^v\d+$/.test(s))
      .pop()!
      .toLowerCase();
  }

  public packageOf(shape: Shape): string {
    const kind = shape.hasTrait("aspec.prelude#event") ? "events" : "api";
    return `${this.base}.${this.module(shape.id.namespace)}.${kind}`;
  }

  public fqcn(shape: Shape): string {
    return `${this.packageOf(shape)}.${shape.id.name}`;
  }

  public emit(file: JavaFile, body: string): void {
    const path = `${this.codegen.options.output}/${file.pkg.replaceAll(".", "/")}/${file.name}.java`;
    if (this.written.has(path)) {
      throw new AspecValidationError(`Two Java files would be written to "${path}". Check the "modules" option.`, { code: "JAVA_DUPLICATE_FILE" });
    }
    this.written.add(path);
    this.codegen.emitArtifact(path, file.render(body));
  }
}
