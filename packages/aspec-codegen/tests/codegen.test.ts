import { describe, expect, test } from "bun:test";
import { ModelSession, parseAspec, Prelude, ServiceShape } from "@aspec-lang/aspec-model";
import { CodeSymbol, CodeWriter, NamingConvention, runDirectedCodegen, ServiceClosure } from "../src";

const MODEL = `
$edition: "2026"
namespace com.baali.shop

enum OrderStatus {
    PENDING = "pending"
    SHIPPED = "shipped"
}

structure Category {
    @required
    name: String
    parent: Category
}

structure Order {
    @required
    id: String
    status: OrderStatus
    category: Category
}

structure UnusedShape {
    note: String
}

operation GetOrder {
    input := {
        @required
        id: String
    }
    output: Order
}

service ShopService {
    version: "2026-01-01"
    operations: [GetOrder]
}
`;

describe("@aspec-lang/aspec-codegen", () => {
  test("NamingConvention formate les identifiants et échappe les mots réservés", () => {
    expect(NamingConvention.toPascalCase("get_user_by_id")).toBe("GetUserById");
    expect(NamingConvention.toCamelCase("GetUserById")).toBe("getUserById");
    expect(NamingConvention.toSnakeCase("userId")).toBe("user_id");
    expect(NamingConvention.toScreamingSnakeCase("userId")).toBe("USER_ID");
    expect(NamingConvention.toKebabCase("UserProfile")).toBe("user-profile");

    const reserved = new Set(["type", "class"]);
    expect(NamingConvention.escapeReservedWord("type", reserved)).toBe("type_");
    expect(NamingConvention.escapeReservedWord("name", reserved)).toBe("name");
  });

  test("CodeWriter gère l'indentation et déduplique les imports", () => {
    const writer = new CodeWriter({
      renderImports: (imports) => [...imports.entries()].map(([from, syms]) => `import { ${[...syms].join(", ")} } from "${from}";`),
    });

    writer.addImport("./models", "User");
    writer.addImport("./models", "User");
    writer.addImport("./models", "Order");

    writer.openBlock("export interface Envelope");
    writer.writeLine("user: User;");
    writer.writeLine("order: Order;");
    writer.closeBlock();

    const output = writer.toString();
    expect(output).toContain('import { User, Order } from "./models";');
    expect(output).toContain("  user: User;");
  });

  test("ServiceClosure extrait uniquement les shapes atteignables, détecte les cycles et exécute DirectedCodegen", async () => {
    const session = new ModelSession(undefined, { minimalPrelude: false });
    session.upsertFile(Prelude.uri, parseAspec(Prelude.text, Prelude.uri), { readonly: true });
    session.addSource(MODEL, "shop.aspec");

    const service = session.getShape("com.baali.shop#ShopService") as ServiceShape;
    const closure = ServiceClosure.fromService(service, session);

    expect(closure.shapes.has("com.baali.shop#UnusedShape")).toBe(false);
    expect(closure.shapes.has("com.baali.shop#Order")).toBe(true);

    expect(closure.isRecursive("com.baali.shop#Category")).toBe(true);
    expect(closure.isRecursive("com.baali.shop#Order")).toBe(false);

    const ids = closure.orderedShapes.map((s) => s.id.name);
    expect(ids.indexOf("OrderStatus")).toBeLessThan(ids.indexOf("Order"));
    expect(ids.indexOf("Category")).toBeLessThan(ids.indexOf("Order"));

    const visited: string[] = [];
    await runDirectedCodegen(
      closure,
      {
        generateEnum: (s) => void visited.push(`enum:${s.id.name}`),
        generateStructure: (s) => void visited.push(`struct:${s.id.name}`),
        generateOperation: (s) => void visited.push(`op:${s.id.name}`),
        generateService: (s) => void visited.push(`service:${s.id.name}`),
      },
      {},
    );

    expect(visited).toContain("enum:OrderStatus");
    expect(visited).toContain("struct:Order");
    expect(visited).toContain("op:GetOrder");
    expect(visited).toContain("service:ShopService");
    expect(new CodeSymbol({ name: "Order", filePath: "models/Order.ts" }).name).toBe("Order");
  });
});
