import { AspecWorkspace } from "@aspec-lang/aspec-build";
import { describe, expect, test } from "bun:test";
import compositionPlugin from "../src";

describe("@aspec-lang/composition-traits", () => {
  test("validates @lookup, @referencesEntity, @referencesBy, @extensible slots, @enriches and @expandable", async () => {
    const workspace = await AspecWorkspace.create({
      rootDir: process.cwd(),
      config: {
        edition: "2026",
        sources: [],
        dependencies: [],
        plugins: {},
      },
      extraPlugins: [compositionPlugin],
    });

    workspace.session.addSource(
      `
      $edition: "2026"
      namespace com.baali.comp

      use aspec.composition#lookup
      use aspec.composition#referencesEntity
      use aspec.composition#referencesBy
      use aspec.composition#extensible
      use aspec.composition#enriches
      use aspec.composition#expandable

      @entity(name: "catalog.product")
      @extensible
      structure Product {
        @required
        @identifier
        id: String

        @extensible
        query: Document

        @extensible
        filter: Document
      }

      @entity(name: "orders.order")
      structure SealedOrder {
        @required
        @identifier
        id: String
      }

      // 1. Contribution avec un champ @required interdit
      structure BadQueryFields {
        @required
        rating: Double
      }

      @enriches("catalog.product")
      structure ProductReviewsA {
        @required
        @identifier
        productId: String

        query: BadQueryFields
      }

      // 2. Contribution sur un slot inexistant
      structure ValidOptionalFields {
        rating: Double
      }

      @enriches("catalog.product")
      structure ProductUnknownSlot {
        @required
        @identifier
        productId: String

        unknownSlot: ValidOptionalFields
      }

      // 3. Collision de champ dans le même slot
      @enriches("catalog.product")
      structure ProductReviewsB {
        @required
        @identifier
        productId: String

        query: ValidOptionalFields
      }

      // 4. Contribution sans @identifier
      @enriches("catalog.product")
      structure MissingIdentifierEnrichment {
        query: ValidOptionalFields
      }

      // 5. Enrichissement sur une entité non @extensible
      @enriches("orders.order")
      structure OrderExtension {
        @required
        @identifier
        orderId: String

        query: ValidOptionalFields
      }

      // 6. Enrichissement sur une entité externe absente de la session (autorisé)
      @enriches("external.unloadedEntity")
      structure ExternalEnrichment {
        @required
        @identifier
        externalId: String

        query: ValidOptionalFields
      }

      // 7. @extensible sur un membre d'une structure non @extensible
      structure NonExtensibleHost {
        @extensible
        slot: Document
      }

      // 8. Références & @expandable
      structure LineItem {
        @referencesEntity("catalog.product")
        @expandable
        productId: String

        @referencesEntity("catalog.product")
        badTypeRef: Integer

        @referencesBy("missingField")
        targetId: String

        @expandable
        orphanExpandable: String
      }

      // 9. @lookup dupliqué
      structure LookupReq { @required ids: StringList }
      structure LookupRes { @required items: StringList }

      @lookup("catalog.product")
      operation LookupProductA { input: LookupReq, output: LookupRes }

      @lookup("catalog.product")
      operation LookupProductB { input: LookupReq, output: LookupRes }
      `,
      "comp.aspec",
    );

    const result = await workspace.build();
    const codes = result.errors.map((e) => e.code);

    expect(codes).toContain("ENRICHMENT_MEMBER_MUST_BE_OPTIONAL");
    expect(codes).toContain("INVALID_ENRICHMENT_SLOT_NAME");
    expect(codes).toContain("DUPLICATE_ENRICHMENT_FIELD");
    expect(codes).toContain("INVALID_ENRICHMENT_IDENTIFIER");
    expect(codes).toContain("TARGET_NOT_EXTENSIBLE");
    expect(codes).toContain("EXTENSIBLE_SLOT_OUTSIDE_EXTENSIBLE_STRUCTURE");
    expect(codes).toContain("INVALID_ENTITY_REFERENCE_TYPE");
    expect(codes).toContain("UNRESOLVED_REFERENCES_BY_MEMBER");
    expect(codes).toContain("EXPANDABLE_WITHOUT_REFERENCE");
    expect(codes).toContain("DUPLICATE_ENTITY_LOOKUP");
  });
});
