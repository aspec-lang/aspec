import { AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude, type ModelSession } from "../model";
import type { Node } from "../nodes";
import { EnumShape, ListShape, MapShape, StructureShape, UnionShape, type Shape } from "../shapes";
import type { TraitValueContext } from "../traits";
import type { ShapeValidator } from "./validator";

function invokeValueHooks(
  targetShape: Shape | undefined,
  hostShape: Shape,
  value: Node | undefined,
  traitName: string,
  path: string,
  containerLocation: SourceLocation,
  session: ModelSession,
  errors: AspecValidationError[],
): void {
  if (!targetShape) return;

  const ctx: TraitValueContext = {
    traitName,
    path,
    containerLocation,
    targetShape,
    hostShape,
    session,
  };

  for (const trait of targetShape.traits.values()) {
    if (!trait.validateValue) continue;
    try {
      trait.validateValue(value, ctx);
    } catch (err) {
      if (err instanceof AspecValidationError) {
        errors.push(err);
      } else {
        errors.push(
          new AspecValidationError(err instanceof Error ? err.message : String(err), {
            code: "TRAIT_VALUE_VALIDATION_FAILED",
            location: value?.source ?? containerLocation,
            cause: err,
          }),
        );
      }
    }
  }
}

function validateNodeAgainstShape(
  node: Node,
  expectedShape: Shape | undefined,
  hostShape: Shape,
  traitName: string,
  path: string,
  session: ModelSession,
  errors: AspecValidationError[],
): boolean {
  if (!expectedShape) return true;

  const loc: SourceLocation = node.source;
  const label = path ? `dans "@${traitName}" (${path})` : `dans "@${traitName}"`;

  switch (expectedShape.type) {
    case "document":
      return true;

    case "string":
    case "timestamp":
    case "blob":
      if (!node.isStringNode()) {
        errors.push(
          new AspecValidationError(`Attendu une chaîne de caractères ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }
      return true;

    case "integer":
    case "long":
      if (!node.isNumberNode() || !Number.isInteger(node.value)) {
        errors.push(
          new AspecValidationError(`Attendu un entier (${expectedShape.type}) ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }
      return true;

    case "float":
    case "double":
      if (!node.isNumberNode()) {
        errors.push(
          new AspecValidationError(`Attendu un nombre (${expectedShape.type}) ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }
      return true;

    case "boolean":
      if (!node.isBooleanNode()) {
        errors.push(
          new AspecValidationError(`Attendu un booléen ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }
      return true;

    case "enum": {
      if (!node.isStringNode()) {
        errors.push(
          new AspecValidationError(`Attendu une valeur d'énumération (string) ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }
      const enumShape = expectedShape as EnumShape;
      const allowed = [...enumShape.entries.values()].map((e) => e.value);
      if (!allowed.includes(node.value)) {
        errors.push(
          new AspecValidationError(
            `Valeur "${node.value}" invalide ${label}. Valeurs attendues : ${allowed.map((v) => `"${v}"`).join(", ")}.`,
            {
              code: "INVALID_ENUM_VALUE",
              location: loc,
            },
          ),
        );
        return false;
      }
      return true;
    }

    case "list": {
      if (!node.isArrayNode()) {
        errors.push(
          new AspecValidationError(`Attendu un tableau (array) ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }
      const listShape = expectedShape as ListShape;
      if (!listShape.hasMember("member")) return true;
      const memberDef = listShape.member;
      const itemTarget = memberDef.target.target;

      node.elements.forEach((el, idx) => {
        const itemPath = `${path}[${idx}]`;
        const isStructurallyValid = validateNodeAgainstShape(el, itemTarget, hostShape, traitName, itemPath, session, errors);
        if (isStructurallyValid) {
          invokeValueHooks(memberDef, hostShape, el, traitName, itemPath, loc, session, errors);
          invokeValueHooks(itemTarget, hostShape, el, traitName, itemPath, loc, session, errors);
        }
      });
      return true;
    }

    case "map": {
      if (!node.isObjectNode()) {
        errors.push(
          new AspecValidationError(`Attendu un objet (map) ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }
      const mapShape = expectedShape as MapShape;
      if (!mapShape.hasMember("value")) return true;
      const valueMember = mapShape.value;
      const valTarget = valueMember.target.target;

      for (const [k, v] of node.members) {
        const nextPath = path ? `${path}.${k}` : k;
        const isStructurallyValid = validateNodeAgainstShape(v, valTarget, hostShape, traitName, nextPath, session, errors);
        if (isStructurallyValid) {
          invokeValueHooks(valueMember, hostShape, v, traitName, nextPath, loc, session, errors);
          invokeValueHooks(valTarget, hostShape, v, traitName, nextPath, loc, session, errors);
        }
      }
      return true;
    }

    case "structure":
    case "union": {
      if (!node.isObjectNode()) {
        errors.push(
          new AspecValidationError(`Attendu un objet ${label}, reçu "${node.type}".`, {
            code: "INVALID_TRAIT_VALUE_TYPE",
            location: loc,
          }),
        );
        return false;
      }

      const agg = expectedShape as StructureShape | UnionShape;

      // 1. Rejeter toute clé inconnue
      for (const [key, valNode] of node.members) {
        if (!agg.hasMember(key)) {
          errors.push(
            new AspecValidationError(`Propriété inconnue "${key}" ${label}.`, {
              code: "UNKNOWN_TRAIT_MEMBER",
              location: valNode.source,
            }),
          );
        }
      }

      // 2. Pour chaque membre déclaré : valider structurellement puis déclencher `validateValue`
      for (const [memberName, memberDef] of agg.members) {
        const valNode = node.getMember(memberName);
        const nextPath = path ? `${path}.${memberName}` : memberName;
        const targetShape = memberDef.target.target;

        if (valNode !== undefined) {
          const isStructurallyValid = validateNodeAgainstShape(valNode, targetShape, hostShape, traitName, nextPath, session, errors);
          if (isStructurallyValid) {
            invokeValueHooks(memberDef, hostShape, valNode, traitName, nextPath, loc, session, errors);
            invokeValueHooks(targetShape, hostShape, valNode, traitName, nextPath, loc, session, errors);
          }
        } else {
          // Membre absent (`undefined`) : permet à `@required` de réagir sans être codé en dur ici
          invokeValueHooks(memberDef, hostShape, undefined, traitName, nextPath, loc, session, errors);
        }
      }

      if (agg instanceof UnionShape && node.members.size !== 1) {
        errors.push(
          new AspecValidationError(`Une union ${label} doit définir exactement un membre (reçu ${node.members.size}).`, {
            code: "INVALID_UNION_VALUE",
            location: loc,
          }),
        );
        return false;
      }
      return true;
    }

    default:
      return true;
  }
}

export class TraitValueValidator implements ShapeValidator {
  public readonly name = "TraitValueValidator";

  public validate(shape: Shape, session: ModelSession): readonly AspecValidationError[] {
    const errors: AspecValidationError[] = [];
    const metaTraitId = Prelude.id("trait");

    for (const trait of shape.traits.values()) {
      const traitShape = session.getShape(trait.id);
      if (!traitShape || !traitShape.hasTrait(metaTraitId)) {
        continue;
      }

      const valueNode = trait.toNode();
      const isStructurallyValid = validateNodeAgainstShape(valueNode, traitShape, shape, trait.id.name, "", session, errors);

      // Si le trait racine est une shape simple (ex: `string pattern`), exécuter ses hooks `validateValue`
      if (isStructurallyValid && !(traitShape instanceof StructureShape) && !(traitShape instanceof UnionShape)) {
        invokeValueHooks(traitShape, shape, valueNode, trait.id.name, "", trait.source, session, errors);
      }
    }

    return errors;
  }
}
