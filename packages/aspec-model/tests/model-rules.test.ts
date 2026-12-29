import { describe, expect, test } from "bun:test";
import { ModelSession, ModelValidator, Prelude } from "../src";

function createFullSession(): ModelSession {
  const session = new ModelSession(undefined, { minimalPrelude: false });
  session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });
  return session;
}

describe("Validation complète de aspec-model (ordre du fichier .aspec)", () => {
  test("1. Valide $edition et les instructions de contrôle", () => {
    const session = createFullSession();
    const validator = new ModelValidator();

    session.addSource(
      `
      $edition: "1999"
      $unknownCtrl: true
      namespace com.baali.test
      `,
      "bad-control.aspec",
    );

    const codes = validator.validateSession(session).map((e) => e.code);
    expect(codes).toContain("UNSUPPORTED_EDITION");
    expect(codes).toContain("UNKNOWN_CONTROL_STATEMENT");
  });

  test("2. Interdit les namespaces réservés aspec.prelude et aspec.api", () => {
    const session = createFullSession();
    const validator = new ModelValidator();

    session.addSource(
      `
      namespace aspec.prelude
      structure Hack {}
      `,
      "reserved-ns.aspec",
    );

    const codes = validator.validateSession(session).map((e) => e.code);
    expect(codes).toContain("RESERVED_NAMESPACE");
  });

  test("3. Valide metadata (doublons et conflits inter-fichiers) et use (format, redondance, conflits)", () => {
    const session = createFullSession();
    const validator = new ModelValidator();

    session.addSource(
      `
      metadata owner = "team-a"
      metadata owner = "team-a"
      namespace com.baali.a
      structure Item { id: String }
      `,
      "a.aspec",
    );

    session.addSource(
      `
      metadata owner = "team-b"
      namespace com.baali.b
      use com.baali.b#SelfShape
      use com.baali.a#Item
      structure Item { id: String }
      structure SelfShape { id: String }
      `,
      "b.aspec",
    );

    const codes = validator.validateSession(session).map((e) => e.code);
    expect(codes).toContain("DUPLICATE_METADATA_KEY");
    expect(codes).toContain("CONFLICTING_METADATA_KEY");
    expect(codes).toContain("REDUNDANT_SELF_USE");
    expect(codes).toContain("CONFLICTING_USE_IMPORT");
  });

  test("4. Valide les shapes (doublons, membres dupliqués, list/map/enum/operation/service) et apply", () => {
    const session = createFullSession();
    const validator = new ModelValidator();

    session.addSource(
      `
      namespace com.baali.shapes

      structure User {
        id: String
        id: Integer
      }

      structure User {}

      list BadList {
        member: String
        extra: Integer
      }

      map BadMap {
        key: User
        value: String
      }

      enum BadEnum {
        A = "same"
        B = "same"
      }

      operation BadOp {
        input: String
        errors: [User]
      }

      service BadService {
        version: "1.0"
        operations: [User]
      }

      apply GhostTarget @deprecated
      apply String @deprecated
      `,
      "shapes.aspec",
    );

    const codes = validator.validateSession(session).map((e) => e.code);
    expect(codes).toContain("DUPLICATE_MEMBER");
    expect(codes).toContain("DUPLICATE_SHAPE");
    expect(codes).toContain("UNEXPECTED_AGGREGATE_MEMBER");
    expect(codes).toContain("INVALID_MAP_KEY_TYPE");
    expect(codes).toContain("DUPLICATE_ENUM_VALUE");
    expect(codes).toContain("INVALID_OPERATION_IO_TARGET");
    expect(codes).toContain("INVALID_OPERATION_ERROR_TARGET");
    expect(codes).toContain("INVALID_SERVICE_OPERATION_TARGET");
    expect(codes).toContain("UNRESOLVED_APPLY_TARGET");
    expect(codes).toContain("READONLY_APPLY_TARGET");
  });

  test("5. Valide les traits natifs du prelude (@default, @precision, @references, @paginated, @field, @reserved)", () => {
    const session = createFullSession();
    const validator = new ModelValidator();

    session.addSource(
      `
      namespace com.baali.traits

      structure Account {
        @required
        id: String
      }

      @reserved(numbers:[2], names: ["legacyCode"])
      structure Order {
        @default("not-an-integer")
        count: Integer

        @precision(digits: 4, scale: 8)
        amount: Decimal

        @references(shape: Account, member: "unknownField")
        accountId: String

        @field(number: 19500)
        systemRangeField: String

        @field(number: 2)
        reservedNumField: String

        legacyCode: String
      }

      @paginated(inputToken: "missingCursor", outputToken: "nextCursor", items: "results")
      operation ListOrders {
        input := {
          cursor: String
        }
        output := {
          nextCursor: String
          results: StringList
        }
      }
      `,
      "traits.aspec",
    );

    const codes = validator.validateSession(session).map((e) => e.code);
    expect(codes).toContain("INVALID_DEFAULT_VALUE");
    expect(codes).toContain("INVALID_PRECISION");
    expect(codes).toContain("INVALID_REFERENCES_MEMBER");
    expect(codes).toContain("RESERVED_SYSTEM_FIELD_NUMBER");
    expect(codes).toContain("RESERVED_FIELD_NUMBER");
    expect(codes).toContain("RESERVED_FIELD_NAME");
    expect(codes).toContain("INVALID_PAGINATION_MEMBER");
  });
});
