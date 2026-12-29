import type { ModelSession, ServiceShape } from "@aspec-lang/aspec-model";
import { AspecError } from "@aspec-lang/aspec-utils";

export interface PluginSchemaProperty {
  readonly type: "string" | "number" | "boolean" | "array" | "object";
  readonly description?: string;
  readonly default?: unknown;
  readonly enum?: readonly (string | number)[];
  readonly required?: boolean;
}

export type PluginSchema = Readonly<Record<string, PluginSchemaProperty>>;

export interface CodegenContext<TOptions extends Record<string, unknown> = Record<string, unknown>> {
  readonly edition: string;
  readonly rootDir: string;
  readonly options: TOptions;
  readonly session: ModelSession;
  readonly services: readonly ServiceShape[];

  emitArtifact(relativePath: string, content: string | Uint8Array): void;
}

export abstract class Codegen<TOptions extends Record<string, unknown> = Record<string, unknown>> {
  public static readonly id: string;
  public static readonly schema?: PluginSchema;

  public abstract generate(context: CodegenContext<TOptions>): void | Promise<void>;
}

export interface CodegenConstructor<T extends Codegen = Codegen> {
  new (): T;
  readonly id: string;
  readonly schema?: PluginSchema;
}

export class AspecPluginOptionsError extends AspecError {
  public constructor(message: string, file?: string) {
    super(message, {
      code: "ASPEC_PLUGIN_OPTIONS_ERROR",
      location: file ? { file, line: 1, column: 1 } : undefined,
    });
  }
}

function matchesSchemaType(value: unknown, expectedType: PluginSchemaProperty["type"]): boolean {
  switch (expectedType) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && !Number.isNaN(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
  }
}

export function resolveCodegenOptions(
  codegenId: string,
  schema: PluginSchema | undefined,
  rawOptions: Record<string, unknown>,
  configFile?: string,
): Record<string, unknown> {
  if (!schema) {
    return { ...rawOptions };
  }

  const resolved: Record<string, unknown> = {};

  for (const key of Object.keys(rawOptions)) {
    if (!(key in schema)) {
      throw new AspecPluginOptionsError(`Option inconnue "${key}" pour le plugin "${codegenId}".`, configFile);
    }
  }

  for (const [key, prop] of Object.entries(schema)) {
    const val = rawOptions[key] !== undefined ? rawOptions[key] : prop.default;

    if (val === undefined) {
      if (prop.required) {
        throw new AspecPluginOptionsError(`Option obligatoire "${key}" manquante pour le plugin "${codegenId}".`, configFile);
      }
      continue;
    }

    if (!matchesSchemaType(val, prop.type)) {
      throw new AspecPluginOptionsError(
        `Option "${key}" du plugin "${codegenId}" : attendu "${prop.type}", reçu "${Array.isArray(val) ? "array" : typeof val}".`,
        configFile,
      );
    }

    if (prop.enum && !prop.enum.includes(val as string | number)) {
      throw new AspecPluginOptionsError(
        `Valeur invalide "${String(val)}" pour "${key}" du plugin "${codegenId}". Valeurs attendues : ${prop.enum.join(", ")}.`,
        configFile,
      );
    }

    resolved[key] = val;
  }

  return resolved;
}
