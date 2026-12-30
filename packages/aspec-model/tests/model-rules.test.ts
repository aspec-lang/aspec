import { describe, expect, test } from "bun:test";
import { ModelSession, ModelValidator, Prelude } from "../src";

function createFullSession(): ModelSession {
  const session = new ModelSession(undefined, { minimalPrelude: false });
  session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });
  return session;
}

describe("Full validation of aspec-model (.aspec file order)", () => {
  test("1. Validates $edition and control statements", () => {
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

  test("2. Forbids the reserved namespaces aspec.prelude and aspec.api", () => {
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

  test("4. Validates shapes (duplicates, duplicated members, list/map/enum/operation/service) and apply", () => {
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

  test("5. Validates the native prelude traits (@default, @precision, @references, @paginated, @field, @reserved)", () => {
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

  test("6. Validates @entity (defaults to structure name, requires @required @identifier, unique entity name)", () => {
    const session = createFullSession();
    const validator = new ModelValidator();

    session.addSource(
      `
      namespace com.baali.entities

      @entity
      structure Product {
        @required
        @identifier
        id: String
      }

      @entity(name: "Product")
      structure DuplicateImplicitProduct {
        @required
        @identifier
        id: String
      }

      @entity
      structure MissingIdEntity {
        title: String
      }

      @entity
      structure OptionalIdEntity {
        @identifier
        id: String
      }
      `,
      "entities.aspec",
    );

    const codes = validator.validateSession(session).map((e) => e.code);
    expect(codes).toContain("DUPLICATE_ENTITY_NAME");
    expect(codes).toContain("MISSING_ENTITY_IDENTIFIER");
    expect(codes).toContain("ENTITY_IDENTIFIER_NOT_REQUIRED");
  });

  test("7. Validates @event (scope defaults to integration, canonical name, orderingKey, uniqueness) and @publishes", () => {
    const session = createFullSession();
    const validator = new ModelValidator();

    session.addSource(
      `
      namespace com.baali.events

      @event(name: "order.paid")
      structure OrderPaidV1 {
        @required
        @orderingKey
        orderId: String
      }

      @event(name: "order.paid", version: 2, scope: "domain")
      structure OrderPaidV2 {
        @required
        orderId: String
      }

      @event(name: "order.paid")
      structure DuplicateOrderPaid {
        @required
        orderId: String
      }

      @event(name: "InvalidEventName")
      structure BadNameEvent {
        @required
        id: String
      }

      @event(name: "order.empty")
      structure EmptyEvent {}

      @event(name: "order.bad_key")
      structure BadOrderingKeyEvent {
        @orderingKey
        partitionId: String

        @outputOnly
        secret: String
      }

      structure NotAnEvent {
        id: String
      }

      @publishes([NotAnEvent])
      operation PayOrder {}
      `,
      "events.aspec",
    );

    const errors = validator.validateSession(session);
    const codes = errors.map((e) => e.code);

    expect(codes).toContain("DUPLICATE_EVENT_NAME");
    expect(codes).toContain("INVALID_EVENT_NAME");
    expect(codes).toContain("EMPTY_EVENT_PAYLOAD");
    expect(codes).toContain("ORDERING_KEY_NOT_REQUIRED");
    expect(codes).toContain("INVALID_EVENT_MEMBER_TRAIT");
    expect(codes).toContain("PUBLISHED_SHAPE_NOT_AN_EVENT");

    // Vérification des valeurs par défaut sur OrderPaidV1
    const orderPaidShape = session.getShape("com.baali.events#OrderPaidV1")!;
    const eventTrait = orderPaidShape.getTrait("aspec.prelude#event") as { scope: string; version: number };
    expect(eventTrait.scope).toBe("integration");
    expect(eventTrait.version).toBe(1);
  });
});
