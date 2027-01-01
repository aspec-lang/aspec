import { describe, expect, test } from "bun:test";
import { ModelSession, ModelValidator, Prelude } from "../src";

function codes(body: string): string[] {
  const session = new ModelSession(undefined, { minimalPrelude: false });
  session.addSource(Prelude.text, Prelude.uri, { readonly: true, content: Prelude.text });
  session.addSource(`namespace app\n${body}`, "service.aspec");
  return new ModelValidator().validateSession(session).map((e) => e.code);
}

const EVENT = '@event(name: "product.created") structure Created { @required id: String }';

describe("services and operations", () => {
  test("accepts events", () => {
    expect(codes(`${EVENT} service S { version: "1" events: [Created] }`)).toEqual([]);
  });

  test.each([
    ['structure Plain {} service S { version: "1" events: [Plain] }', "INVALID_SERVICE_EVENT_TARGET"],
    ['service S { version: "1" events: [Missing] }', "UNRESOLVED_REFERENCE"],
    [`${EVENT} service S { version: "1" events: [Created, Created] }`, "DUPLICATE_REFERENCE"],
    ['service S { version: "1" operations: [] operations: [] }', "DUPLICATE_PROPERTY"],
    ["operation O { errors: [] errors: [] }", "DUPLICATE_PROPERTY"],
    ["operation O { input := {} input := {} }", "DUPLICATE_PROPERTY"],
    ["structure In {} operation O { input: In input := {} }", "DUPLICATE_PROPERTY"],
    ["structure Out {} operation O { output: Out output: Out }", "DUPLICATE_PROPERTY"],
    ["structure In {} operation O { inputs: In }", "UNKNOWN_PROPERTY"],
  ])("rejects %s", (body, code) => {
    expect(codes(body)).toContain(code);
  });
});
