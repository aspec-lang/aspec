import { AspecModelError, type FromSourceLocation, type SourceLocation } from "@aspec-lang/aspec-utils";
import type { ArrayNode } from "./array-node";
import type { BooleanNode } from "./boolean-node";
import type { NullNode } from "./null-node";
import type { NumberNode } from "./number-node";
import type { ObjectNode } from "./object-node";
import type { StringNode } from "./string-node";

export type NodeType = "null" | "boolean" | "number" | "string" | "array" | "object";

const DEFAULT_LOCATION: SourceLocation = { line: 0, column: 0 };

export abstract class Node implements FromSourceLocation {
  public abstract readonly type: NodeType;
  public readonly source: SourceLocation;

  protected constructor(source: SourceLocation = DEFAULT_LOCATION) {
    this.source = source;
  }

  public isNullNode(): this is NullNode {
    return this.type === "null";
  }

  public isBooleanNode(): this is BooleanNode {
    return this.type === "boolean";
  }

  public isNumberNode(): this is NumberNode {
    return this.type === "number";
  }

  public isStringNode(): this is StringNode {
    return this.type === "string";
  }

  public isArrayNode(): this is ArrayNode {
    return this.type === "array";
  }

  public isObjectNode(): this is ObjectNode {
    return this.type === "object";
  }

  public expectStringNode(message?: string): StringNode {
    if (!this.isStringNode()) {
      throw new AspecModelError(message ?? `Attendu une chaîne de caractères (string), reçu "${this.type}".`, {
        code: "EXPECTED_STRING_NODE",
        location: this.source,
      });
    }
    return this;
  }

  public expectNumberNode(message?: string): NumberNode {
    if (!this.isNumberNode()) {
      throw new AspecModelError(message ?? `Attendu un nombre (number), reçu "${this.type}".`, { code: "EXPECTED_NUMBER_NODE", location: this.source });
    }
    return this;
  }

  public expectBooleanNode(message?: string): BooleanNode {
    if (!this.isBooleanNode()) {
      throw new AspecModelError(message ?? `Attendu un booléen (boolean), reçu "${this.type}".`, { code: "EXPECTED_BOOLEAN_NODE", location: this.source });
    }
    return this;
  }

  public expectArrayNode(message?: string): ArrayNode {
    if (!this.isArrayNode()) {
      throw new AspecModelError(message ?? `Attendu un tableau (array), reçu "${this.type}".`, { code: "EXPECTED_ARRAY_NODE", location: this.source });
    }
    return this;
  }

  public expectObjectNode(message?: string): ObjectNode {
    if (!this.isObjectNode()) {
      throw new AspecModelError(message ?? `Attendu un objet (object), reçu "${this.type}".`, { code: "EXPECTED_OBJECT_NODE", location: this.source });
    }
    return this;
  }

  public abstract toJson(): unknown;
}
