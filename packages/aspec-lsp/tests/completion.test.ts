import { describe, expect, test } from "bun:test";
import { ModelSession, parseAspec } from "@aspec-lang/aspec-model";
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
    ["chaîne", `${NS}@documentation("a @| b")\nstructure A {}`],
    ["chaîne non fermée", `${NS}structure A {}\n@tag(name: "x|`],
    ["commentaire ligne", `${NS}// @|`],
    ["commentaire bloc", `${NS}/* id: | */`],
    ["nom de déclaration", `${NS}structure Us|`],
    ["nom de membre", `${NS}structure A {\n  na|\n}`],
    ["après une cible", `${NS}structure A {\n  id: String |\n}`],
    ["namespace", `namespace ap|`],
    ["enum", `${NS}enum E {\n  |\n}`],
  ])("%s", (_, source) => expect(labels(source)).toEqual([]));
});

describe("noms de traits", () => {
  test("respecte private et le selector", () => {
    const onStructure = labels(`${NS}@|\nstructure A {}`);
    expect(onStructure).toContain("required");
    expect(onStructure).not.toContain("hidden");
    expect(onStructure).not.toContain("tag");
    expect(labels(`${NS}structure A {\n  @|\n  id: String\n}`)).toContain("tag");
  });

  test("un trait private reste visible dans son namespace", () => {
    expect(labels(`namespace app\n@trait\n@aspec.prelude#private\nstructure mine {}\n@|\nstructure A {}`)).toContain("mine");
  });

  test("pas de doublon et ouverture des parenthèses", () => {
    expect(labels(`${NS}@required\n@|\nstructure A {}`)).not.toContain("required");
    const tag = complete(`${NS}structure A {\n  @ta|\n  id: String\n}`).find((i) => i.label === "tag")!;
    expect((tag.textEdit as { newText: string }).newText).toBe("tag($0)");
  });
});

describe("intérieur d'un trait", () => {
  const inMember = (args: string) => `${NS}structure A {\n  @tag(${args}\n  id: String\n}`;

  test("membres, sans ceux déjà écrits", () => {
    expect(labels(inMember("|)"))).toEqual(["name", "mode", "nested", "flags"]);
    expect(labels(inMember('name: "a", |)'))).toEqual(["mode", "nested", "flags"]);
  });
  test("suit le chemin", () => {
    expect(labels(inMember("nested: { |})"))).toEqual(["enabled", "deep"]);
    expect(labels(inMember("nested: { enabled: |})"))).toEqual(["true", "false"]);
    expect(labels(inMember("nested: { deep: { level: |}})"))).toEqual(['"fast"', '"SLOW"']);
    expect(labels(inMember("flags: [|])"))).toEqual(['"fast"', '"SLOW"']);
  });
  test("parenthèse non fermée : la suite du fichier n'est pas contaminée", () => {
    expect(labels(`${NS}@tag(\nstructure B {\n  x: |\n}`)).toContain("String");
  });
  test("trait déclaré dans un document qui ne parse pas", () => {
    expect(labels(`namespace app\n@trait\nstructure t { a: String, b: Integer }\n@t(|`)).toEqual(["a", "b"]);
  });
});

describe("cibles", () => {
  test("types de données seulement, avec import automatique", () => {
    const items = complete(`${NS}structure A {\n  owner: |\n}`);
    const names = items.map((i) => i.label);
    expect(names).toContain("String");
    expect(names).toContain("A");
    expect(names).not.toContain("GetUser");
    expect(names).not.toContain("tag");
    expect(names).not.toContain("required");
    expect(items.find((i) => i.label === "User")!.additionalTextEdits![0]!.newText).toBe("\nuse lib#User");
  });
  test("clé de map : string ou enum", () => {
    const names = labels(`${NS}map M {\n  key: |\n}`);
    expect(names).toContain("String");
    expect(names).toContain("Mode");
    expect(names).not.toContain("User");
  });
  test("ShapeId qualifié", () => {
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
  test("mots-clés", () => {
    expect(labels("|")).toEqual(["namespace", "metadata"]);
    expect(labels(`${NS}|`)).toContain("structure");
  });
  test("clés restantes", () => {
    expect(labels(`${NS}operation O {\n  errors: []\n  |\n}`)).toEqual(["input", "input :=", "output", "output :="]);
    expect(labels(`${NS}list L {\n  |\n}`)).toEqual(["member"]);
  });
  test("use", () => {
    expect(labels(`namespace app\nuse |`)).toContain("lib#User");
    expect(labels(`namespace app\nuse |`)).not.toContain("lib#hidden");
  });
});
