import { ModelSession, parseAspec } from "@aspec-lang/aspec-model";
import { describe, expect, test } from "bun:test";
import { TextDocument } from "vscode-languageserver-textdocument";
import { provideCompletions } from "../src/completion";

const LIB = `namespace lib
@trait(selector: "structure > member")
structure tag { name: String, mode: Mode, nested: Nested, flags: Flags }
structure Nested { enabled: Boolean, deep: Deep }
structure Deep { level: Mode }
list Flags { member: Mode }
enum Mode { FAST = "fast", SLOW }
@trait
@aspec.prelude#private
structure hidden {}
structure User { id: String }
operation GetUser {}
`;

function complete(marked: string) {
  const session = new ModelSession();
  session.upsertFile("/lib.aspec", parseAspec(LIB, "/lib.aspec"));
  const offset = marked.indexOf("|");
  const doc = TextDocument.create("file:///app.aspec", "aspec", 1, marked.replace("|", ""));
  return provideCompletions(doc, "/app.aspec", doc.positionAt(offset), session);
}
const labels = (source: string) => complete(source).map((i) => i.label);
const NS = "namespace app\nuse lib#tag\n";

describe("aucune suggestion", () => {
  test.each([
    ["string", `${NS}@documentation("a @| b")\nstructure A {}`],
    ["unterminated string", `${NS}structure A {}\n@tag(name: "x|`],
    ["commentaire ligne", `${NS}// @|`],
    ["commentaire bloc", `${NS}/* id: | */`],
    ["declaration name", `${NS}structure Us|`],
    ["nom de membre", `${NS}structure A {\n  na|\n}`],
    ["after a target", `${NS}structure A {\n  id: String |\n}`],
    ["namespace", `namespace ap|`],
    ["enum", `${NS}enum E {\n  |\n}`],
  ])("%s", (_, source) => expect(labels(source)).toEqual([]));
});

describe("noms de traits", () => {
  test("honors private and the selector", () => {
    const onStructure = labels(`${NS}@|\nstructure A {}`);
    expect(onStructure).toContain("required");
    expect(onStructure).not.toContain("hidden");
    expect(onStructure).not.toContain("tag");
    expect(labels(`${NS}structure A {\n  @|\n  id: String\n}`)).toContain("tag");
  });

  test("a private trait stays visible in its namespace", () => {
    expect(labels(`namespace app\n@trait\n@aspec.prelude#private\nstructure mine {}\n@|\nstructure A {}`)).toContain("mine");
  });

  test("no duplicates, and parentheses are opened", () => {
    expect(labels(`${NS}@required\n@|\nstructure A {}`)).not.toContain("required");
    const tag = complete(`${NS}structure A {\n  @ta|\n  id: String\n}`).find((i) => i.label === "tag")!;
    expect((tag.textEdit as { newText: string }).newText).toBe("tag($0)");
  });
});

describe("inside a trait", () => {
  const inMember = (args: string) => `${NS}structure A {\n  @tag(${args}\n  id: String\n}`;

  test("members, excluding those already written", () => {
    expect(labels(inMember("|)"))).toEqual(["name", "mode", "nested", "flags"]);
    expect(labels(inMember('name: "a", |)'))).toEqual(["mode", "nested", "flags"]);
  });
  test("follows the path", () => {
    expect(labels(inMember("nested: { |})"))).toEqual(["enabled", "deep"]);
    expect(labels(inMember("nested: { enabled: |})"))).toEqual(["true", "false"]);
    expect(labels(inMember("nested: { deep: { level: |}})"))).toEqual(['"fast"', '"SLOW"']);
    expect(labels(inMember("flags: [|])"))).toEqual(['"fast"', '"SLOW"']);
  });
  test("unclosed parenthesis: the rest of the file is not polluted", () => {
    expect(labels(`${NS}@tag(\nstructure B {\n  x: |\n}`)).toContain("String");
  });
  test("trait declared in a document that does not parse", () => {
    expect(labels(`namespace app\n@trait\nstructure t { a: String, b: Integer }\n@t(|`)).toEqual(["a", "b"]);
  });
});

describe("cibles", () => {
  test("data types only, with auto-import", () => {
    const items = complete(`${NS}structure A {\n  owner: |\n}`);
    const names = items.map((i) => i.label);
    expect(names).toContain("String");
    expect(names).toContain("A");
    expect(names).not.toContain("GetUser");
    expect(names).not.toContain("tag");
    expect(names).not.toContain("required");
    expect(items.find((i) => i.label === "User")!.additionalTextEdits![0]!.newText).toBe("\nuse lib#User");
  });

  test("map key: string or enum", () => {
    const names = labels(`${NS}map M {\n  key: |\n}`);
    expect(names).toContain("String");
    expect(names).toContain("Mode");
    expect(names).not.toContain("User");
  });

  test("qualified ShapeId", () => {
    const user = complete(`${NS}structure A {\n  o: lib#U|\n}`).find((i) => i.label === "lib#User")!;
    expect(user.additionalTextEdits).toBeUndefined();
  });

  test("input, errors, operations", () => {
    expect(labels(`${NS}operation O {\n  input: |\n}`)).not.toContain("String");
    expect(labels(`${NS}operation O {\n  errors: [|]\n}`)).toContain("User");
    expect(labels(`${NS}service S {\n  operations: [|]\n}`)).toEqual(["GetUser"]);
  });

  test("structure inline", () => {
    expect(labels(`${NS}operation O {\n  input := {\n    id: |\n  }\n}`)).toContain("String");
  });
});

describe("racine et blocs", () => {
  test("keywords", () => {
    expect(labels("|")).toEqual(["namespace", "metadata"]);
    expect(labels(`${NS}|`)).toContain("structure");
  });

  test("remaining keys", () => {
    expect(labels(`${NS}operation O {\n  errors: []\n  |\n}`)).toEqual(["input", "input :=", "output", "output :="]);
    expect(labels(`${NS}list L {\n  |\n}`)).toEqual(["member"]);
  });

  test("use", () => {
    expect(labels(`namespace app\nuse |`)).toContain("lib#User");
    expect(labels(`namespace app\nuse |`)).not.toContain("lib#hidden");
  });

  test("suggests the values of a private enum used by a trait", () => {
    const session = new ModelSession();
    session.upsertFile(
      "/web.aspec",
      parseAspec('namespace web\n@aspec.prelude#private\nenum Method { GET = "get" }\n@trait structure route { method: Method }', "/web.aspec"),
    );

    const source = "namespace app\nuse web#route\n@route(method: |)\noperation O {}";
    const doc = TextDocument.create("file:///app.aspec", "aspec", 1, source.replace("|", ""));
    const items = provideCompletions(doc, "/app.aspec", doc.positionAt(source.indexOf("|")), session);

    expect(items.map((i) => i.label)).toEqual(['"get"']);
  });
});
