// bun scripts/translate.ts extract   -> écrit les chaînes françaises dans DICTIONARY
// bun scripts/translate.ts apply     -> remplace chaque chaîne par sa traduction

// ===== Chemins =====
const SOURCES = ["packages/**/*.ts", "editors/vscode/src/**/*.ts"];
const DICTIONARY = "translations.json";
// ===================

import ts from "ts5";

const FRENCH = /[éèêëàâçùûîïôœÉÈÀÇ]|\b(le|la|les|un|une|des|du|dans|est|pas|sur|pour|doit|avec|aucun|introuvable|inconnu|fichier|requis|attendu)\b/i;

type Literal = ts.StringLiteral | ts.NoSubstitutionTemplateLiteral | ts.TemplateExpression;

const isLiteral = (node: ts.Node): node is Literal => ts.isStringLiteralLike(node) || ts.isTemplateExpression(node);

const parse = (path: string, code: string) => ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true);

/** Chaînes françaises d'un fichier. Les commentaires ne sont pas des nœuds : ils restent intacts. */
function frenchLiterals(source: ts.SourceFile): Literal[] {
  const found: Literal[] = [];
  const visit = (node: ts.Node) => {
    if (isLiteral(node) && FRENCH.test(node.getText(source))) found.push(node);
    else ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Les expressions `${...}` d'une chaîne, ou `undefined` si ce n'est pas UNE chaîne valide. */
function placeholders(text: string): string | undefined {
  const source = parse("check.ts", `(${text});`);
  const [statement, extra] = source.statements;
  if (extra || !statement || !ts.isExpressionStatement(statement)) return undefined;
  if (!ts.isParenthesizedExpression(statement.expression)) return undefined;

  const literal = statement.expression.expression;
  if (!isLiteral(literal) || literal.getText(source) !== text) return undefined;

  const spans = ts.isTemplateExpression(literal) ? literal.templateSpans : [];
  return JSON.stringify(spans.map((span) => span.expression.getText(source)).sort());
}

async function files(): Promise<string[]> {
  const found: string[] = [];
  for (const pattern of SOURCES) {
    for await (const path of new Bun.Glob(pattern).scan(".")) {
      if (!/(^|\/)(node_modules|dist|build)\//.test(path)) found.push(path);
    }
  }
  if (found.length === 0) throw new Error("Aucun fichier .ts trouvé : lance le script depuis la racine.");
  return found.sort();
}

async function readDictionary(): Promise<Record<string, string>> {
  const file = Bun.file(DICTIONARY);
  return (await file.exists()) ? await file.json() : {};
}

async function extract() {
  const previous = await readDictionary();
  const dictionary: Record<string, string> = {};

  for (const path of await files()) {
    const source = parse(path, await Bun.file(path).text());
    for (const literal of frenchLiterals(source)) {
      const text = literal.getText(source);
      dictionary[text] = previous[text] ?? "";
    }
  }

  await Bun.write(DICTIONARY, JSON.stringify(dictionary, null, 2));
  console.log(`${Object.keys(dictionary).length} chaînes écrites dans ${DICTIONARY}`);
}

async function apply() {
  const dictionary = await readDictionary();

  // 1. Tout vérifier avant d'écrire quoi que ce soit.
  const invalid = Object.entries(dictionary).filter(([from, to]) => to && placeholders(from) !== placeholders(to));
  if (invalid.length > 0) {
    console.error("Aucun fichier modifié. Traductions invalides (guillemets ou ${...}) :");
    for (const [from, to] of invalid) console.error(`\n  ${from}\n  ${to}`);
    process.exit(1);
  }

  let count = 0;
  for (const path of await files()) {
    let code = await Bun.file(path).text();
    const source = parse(path, code);

    // De la fin vers le début : les positions précédentes restent valables.
    for (const literal of frenchLiterals(source).reverse()) {
      const translation = dictionary[literal.getText(source)];
      if (!translation) continue;
      code = code.slice(0, literal.getStart(source)) + translation + code.slice(literal.getEnd());
      count++;
    }

    await Bun.write(path, code);
  }
  console.log(`${count} chaînes remplacées`);
}

if (Bun.argv[2] === "extract") await extract();
else if (Bun.argv[2] === "apply") await apply();
else console.log("Usage : bun scripts/translate.ts extract | apply");
