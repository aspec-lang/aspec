import { createToken, Lexer } from "chevrotain";

// --- 1. Espaces & Commentaires (Skipped) ---
export const WhiteSpace = createToken({
  name: "WhiteSpace",
  pattern: /\s+/,
  group: Lexer.SKIPPED,
});

export const LineComment = createToken({
  name: "LineComment",
  pattern: /\/\/[^\n\r]*/,
  group: Lexer.SKIPPED,
});

export const BlockComment = createToken({
  name: "BlockComment",
  pattern: /\/\*[\s\S]*?\*\//,
  group: Lexer.SKIPPED,
});

// --- 2. Identifiant (défini avant les mots-clés pour `longer_alt`) ---
export const Identifier = createToken({
  name: "Identifier",
  pattern: /[a-zA-Z_][a-zA-Z0-9_]*/,
});

const createKeyword = (name: string, pattern: RegExp) => createToken({ name, pattern, longer_alt: Identifier });

// --- 3. Mots-clés ---
export const Namespace = createKeyword("Namespace", /namespace/);
export const Use = createKeyword("Use", /use/);
export const Metadata = createKeyword("Metadata", /metadata/);
export const Apply = createKeyword("Apply", /apply/);

export const Service = createKeyword("Service", /service/);
export const Operation = createKeyword("Operation", /operation/);
export const Structure = createKeyword("Structure", /structure/);
export const Union = createKeyword("Union", /union/);
export const List = createKeyword("List", /list/);
export const Map = createKeyword("Map", /map/);
export const Enum = createKeyword("Enum", /enum/);

// Types primitifs
export const StringType = createKeyword("StringType", /string/);
export const IntegerType = createKeyword("IntegerType", /integer/);
export const LongType = createKeyword("LongType", /long/);
export const FloatType = createKeyword("FloatType", /float/);
export const DoubleType = createKeyword("DoubleType", /double/);
export const BooleanType = createKeyword("BooleanType", /boolean/);
export const TimestampType = createKeyword("TimestampType", /timestamp/);
export const BlobType = createKeyword("BlobType", /blob/);
export const DocumentType = createKeyword("DocumentType", /document/);

// Littéraux booléens & null
export const True = createKeyword("True", /true/);
export const False = createKeyword("False", /false/);
export const Null = createKeyword("Null", /null/);

// --- 4. Littéraux Valeurs ---
export const StringLiteral = createToken({
  name: "StringLiteral",
  pattern: /"(?:[^\\"]|\\(?:[bfnrtv"\\/]|u[0-9a-fA-F]{4}))*"/,
});

export const NumberLiteral = createToken({
  name: "NumberLiteral",
  pattern: /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/,
});

// --- 5. Symboles & Ponctuation ---
export const At = createToken({ name: "At", pattern: /@/ });
export const Hash = createToken({ name: "Hash", pattern: /#/ });
export const Dollar = createToken({ name: "Dollar", pattern: /\$/ });
// export const Colon = createToken({ name: "Colon", pattern: /:/ });
export const Equals = createToken({ name: "Equals", pattern: /=/ });
export const Comma = createToken({ name: "Comma", pattern: /,/ });
export const Dot = createToken({ name: "Dot", pattern: /\./ });
export const LCurly = createToken({ name: "LCurly", pattern: /\{/ });
export const RCurly = createToken({ name: "RCurly", pattern: /\}/ });
export const LBracket = createToken({ name: "LBracket", pattern: /\[/ });
export const RBracket = createToken({ name: "RBracket", pattern: /\]/ });
export const LParen = createToken({ name: "LParen", pattern: /\(/ });
export const RParen = createToken({ name: "RParen", pattern: /\)/ });

// Dans la section 5. Symboles & Ponctuation (IMPORTANT : ColonEquals AVANT Colon !)
export const ColonEquals = createToken({ name: "ColonEquals", pattern: /:=/ });
export const Colon = createToken({ name: "Colon", pattern: /:/ });
export const Semicolon = createToken({ name: "Semicolon", pattern: /;/ });

// L'ordre est crucial : commentaires avant symboles, mots-clés avant Identifier
export const ALL_TOKENS = [
  WhiteSpace,
  LineComment,
  BlockComment,
  // Mots-clés
  Namespace,
  Use,
  Metadata,
  Apply,
  Service,
  Operation,
  Structure,
  Union,
  List,
  Map,
  Enum,
  StringType,
  IntegerType,
  LongType,
  FloatType,
  DoubleType,
  BooleanType,
  TimestampType,
  BlobType,
  DocumentType,
  True,
  False,
  Null,
  // Identifiant & Littéraux
  Identifier,
  StringLiteral,
  NumberLiteral,
  // Ponctuation
  At,
  Hash,
  Dollar,
  ColonEquals,
  Colon,
  Equals,
  Comma,
  Semicolon,
  Dot,
  LCurly,
  RCurly,
  LBracket,
  RBracket,
  LParen,
  RParen,
];
