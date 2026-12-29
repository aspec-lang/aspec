import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude, type ModelSession } from "../../model";
import type { Node } from "../../nodes";
import { EnumShape, ListShape, MapShape, MemberShape, StructureShape, UnionShape, type Shape } from "../../shapes";
import { Trait } from "../trait";

function checkDefaultCompatibility(value: Node, targetShape: Shape | undefined, memberId: string): void {
  if (!targetShape) return;

  if (value.isNullNode()) {
    throw new AspecValidationError(`La valeur @default sur "${memberId}" ne peut pas être null (utilisez @nullable si null est autorisé).`, {
      code: "INVALID_DEFAULT_VALUE",
      location: value.source,
    });
  }

  switch (targetShape.type) {
    case "document":
      return;
    case "string":
    case "timestamp":
    case "blob":
      if (!value.isStringNode()) {
        throw new AspecValidationError(`@default sur "${memberId}" attend une chaîne (string), reçu "${value.type}".`, {
          code: "INVALID_DEFAULT_VALUE",
          location: value.source,
        });
      }
      return;
    case "integer":
    case "long":
      if (!value.isNumberNode() || !Number.isInteger(value.value)) {
        throw new AspecValidationError(`@default sur "${memberId}" attend un entier (${targetShape.type}), reçu "${value.type}".`, {
          code: "INVALID_DEFAULT_VALUE",
          location: value.source,
        });
      }
      return;
    case "float":
    case "double":
      if (!value.isNumberNode()) {
        throw new AspecValidationError(`@default sur "${memberId}" attend un nombre (${targetShape.type}), reçu "${value.type}".`, {
          code: "INVALID_DEFAULT_VALUE",
          location: value.source,
        });
      }
      return;
    case "boolean":
      if (!value.isBooleanNode()) {
        throw new AspecValidationError(`@default sur "${memberId}" attend un booléen (boolean), reçu "${value.type}".`, {
          code: "INVALID_DEFAULT_VALUE",
          location: value.source,
        });
      }
      return;
    case "enum": {
      if (!value.isStringNode()) {
        throw new AspecValidationError(`@default sur "${memberId}" attend une valeur d'énumération (string), reçu "${value.type}".`, {
          code: "INVALID_DEFAULT_VALUE",
          location: value.source,
        });
      }
      const enumShape = targetShape as EnumShape;
      const allowed = [...enumShape.entries.values()].map((e) => e.value);
      if (!allowed.includes(value.value)) {
        throw new AspecValidationError(
          `Valeur @default "${value.value}" invalide pour "${memberId}". Valeurs attendues : ${allowed.map((v) => `"${v}"`).join(", ")}.`,
          { code: "INVALID_DEFAULT_VALUE", location: value.source },
        );
      }
      return;
    }
    case "list": {
      if (!value.isArrayNode()) {
        throw new AspecValidationError(`@default sur "${memberId}" attend un tableau (array), reçu "${value.type}".`, {
          code: "INVALID_DEFAULT_VALUE",
          location: value.source,
        });
      }
      const listShape = targetShape as ListShape;
      if (listShape.hasMember("member")) {
        for (const el of value.elements) {
          checkDefaultCompatibility(el, listShape.member.target.target, memberId);
        }
      }
      return;
    }
    case "map":
    case "structure":
    case "union":
      if (!value.isObjectNode()) {
        throw new AspecValidationError(`@default sur "${memberId}" attend un objet, reçu "${value.type}".`, {
          code: "INVALID_DEFAULT_VALUE",
          location: value.source,
        });
      }
      if (targetShape instanceof StructureShape || targetShape instanceof UnionShape) {
        for (const [k, v] of value.members) {
          const m = targetShape.getMember(k);
          if (!m) {
            throw new AspecValidationError(`Propriété inconnue "${k}" dans @default sur "${memberId}".`, {
              code: "INVALID_DEFAULT_VALUE",
              location: v.source,
            });
          }
          checkDefaultCompatibility(v, m.target.target, `${memberId}.${k}`);
        }
      } else if (targetShape instanceof MapShape && targetShape.hasMember("value")) {
        for (const [k, v] of value.members) {
          checkDefaultCompatibility(v, targetShape.value.target.target, `${memberId}[${k}]`);
        }
      }
  }
}

export class DefaultTrait extends Trait {
  public static readonly id = Prelude.id("default");
  public readonly id = DefaultTrait.id;
  public readonly value: Node;

  public constructor(value: Node, source: SourceLocation) {
    super(source);
    this.value = value;
  }

  public static fromNode(node: Node, source: SourceLocation): DefaultTrait {
    return new DefaultTrait(node, source);
  }

  public override toNode(): Node {
    return this.value;
  }

  public override validateShape(target: Shape, _session: ModelSession): void {
    if (!(target instanceof MemberShape)) return;
    checkDefaultCompatibility(this.value, target.target.target, target.id.toString());
  }
}
