import { CstParser } from "chevrotain";
import * as T from "../lexer/tokens";

export class AspecParser extends CstParser {
  public constructor() {
    super(T.ALL_TOKENS, {
      recoveryEnabled: true,
    });
    this.performSelfAnalysis();
  }

  // --- Point d'entrée d'un fichier .aspec ---
  public modelFile = this.RULE("modelFile", () => {
    this.MANY(() => {
      this.SUBRULE(this.controlStatement);
    });
    this.MANY2(() => {
      this.SUBRULE(this.metadataStatement);
    });
    this.SUBRULE(this.namespaceStatement);
    this.MANY3(() => {
      this.SUBRULE(this.useStatement);
    });
    this.MANY4(() => {
      this.OR([{ ALT: () => this.SUBRULE(this.shapeStatement) }, { ALT: () => this.SUBRULE(this.applyStatement) }]);
    });
  });

  // --- Control ($edition: "2026";) ---
  public controlStatement = this.RULE("controlStatement", () => {
    this.CONSUME(T.Dollar);
    this.SUBRULE(this.objectKey);
    this.CONSUME(T.Colon);
    this.SUBRULE(this.nodeValue);
    this.OPTION(() => this.CONSUME(T.Semicolon));
  });

  // --- Identifiants & Références ---
  public identifierName = this.RULE("identifierName", () => {
    this.OR([
      { ALT: () => this.CONSUME(T.Identifier) },
      ...T.CONTEXTUAL_KEYWORD_TOKENS.map((tok) => ({
        ALT: () => this.CONSUME(tok),
      })),
    ]);
  });

  public namespaceName = this.RULE("namespaceName", () => {
    this.SUBRULE(this.identifierName);
    this.MANY(() => {
      this.CONSUME(T.Dot);
      this.SUBRULE2(this.identifierName);
    });
  });

  /**
   * Reconnaît :
   * - Name
   * - Name$member
   * - namespace.name#Name
   * - namespace.name#Name$member
   */
  public shapeId = this.RULE("shapeId", () => {
    this.SUBRULE(this.identifierName);
    this.OPTION(() => {
      this.MANY(() => {
        this.CONSUME(T.Dot);
        this.SUBRULE2(this.identifierName);
      });
      this.CONSUME(T.Hash);
      this.SUBRULE3(this.identifierName);
    });
    this.OPTION2(() => {
      this.CONSUME(T.Dollar);
      this.SUBRULE4(this.identifierName);
    });
  });

  // --- Statements de contrôle ---
  public metadataStatement = this.RULE("metadataStatement", () => {
    this.CONSUME(T.Metadata);
    this.SUBRULE(this.objectKey);
    this.CONSUME(T.Equals);
    this.SUBRULE(this.nodeValue);
  });

  public namespaceStatement = this.RULE("namespaceStatement", () => {
    this.CONSUME(T.Namespace);
    this.SUBRULE(this.namespaceName);
  });

  public useStatement = this.RULE("useStatement", () => {
    this.CONSUME(T.Use);
    this.SUBRULE(this.shapeId);
  });

  public applyStatement = this.RULE("applyStatement", () => {
    this.CONSUME(T.Apply);
    this.SUBRULE(this.shapeId);
    this.OR([
      { ALT: () => this.AT_LEAST_ONE(() => this.SUBRULE(this.trait)) },
      {
        ALT: () => {
          this.CONSUME(T.LCurly);
          this.MANY(() => this.SUBRULE2(this.trait));
          this.CONSUME(T.RCurly);
        },
      },
    ]);
  });

  // --- Traits (Agnostiques) ---
  public trait = this.RULE("trait", () => {
    this.CONSUME(T.At);
    this.SUBRULE(this.shapeId);
    this.OPTION(() => {
      this.CONSUME(T.LParen);
      this.OPTION2(() => {
        this.OR([
          {
            GATE: () => this.LA(2).tokenType === T.Colon,
            ALT: () => this.SUBRULE(this.traitObjectBody),
          },
          { ALT: () => this.SUBRULE(this.nodeValue) },
        ]);
      });
      this.CONSUME(T.RParen);
    });
  });

  public traitObjectBody = this.RULE("traitObjectBody", () => {
    this.AT_LEAST_ONE(() => {
      this.SUBRULE(this.objectKey);
      this.CONSUME(T.Colon);
      this.SUBRULE(this.nodeValue);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
  });

  // --- Valeurs génériques (NodeValue) ---
  public nodeValue = this.RULE("nodeValue", () => {
    this.OR([
      { ALT: () => this.CONSUME(T.StringLiteral) },
      { ALT: () => this.CONSUME(T.NumberLiteral) },
      { ALT: () => this.CONSUME(T.True) },
      { ALT: () => this.CONSUME(T.False) },
      { ALT: () => this.CONSUME(T.Null) },
      { ALT: () => this.SUBRULE(this.arrayNode) },
      { ALT: () => this.SUBRULE(this.objectNode) },
      { ALT: () => this.SUBRULE(this.shapeId) },
    ]);
  });

  public arrayNode = this.RULE("arrayNode", () => {
    this.CONSUME(T.LBracket);
    this.MANY(() => {
      this.SUBRULE(this.nodeValue);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RBracket);
  });

  public objectNode = this.RULE("objectNode", () => {
    this.CONSUME(T.LCurly);
    this.MANY(() => {
      this.SUBRULE(this.objectKey);
      this.CONSUME(T.Colon);
      this.SUBRULE(this.nodeValue);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });

  public objectKey = this.RULE("objectKey", () => {
    this.OR([
      { ALT: () => this.SUBRULE(this.identifierName) },
      { ALT: () => this.CONSUME(T.StringLiteral) },
      { ALT: () => this.CONSUME(T.True) },
      { ALT: () => this.CONSUME(T.False) },
      { ALT: () => this.CONSUME(T.Null) },
    ]);
  });

  // --- Déclarations de Shapes ---
  public shapeStatement = this.RULE("shapeStatement", () => {
    this.MANY(() => {
      this.SUBRULE(this.trait);
    });
    this.OR([
      { ALT: () => this.SUBRULE(this.simpleShape) },
      { ALT: () => this.SUBRULE(this.structureShape) },
      { ALT: () => this.SUBRULE(this.unionShape) },
      { ALT: () => this.SUBRULE(this.listShape) },
      { ALT: () => this.SUBRULE(this.mapShape) },
      { ALT: () => this.SUBRULE(this.enumShape) },
      { ALT: () => this.SUBRULE(this.serviceShape) },
      { ALT: () => this.SUBRULE(this.operationShape) },
    ]);
  });

  // --- Inline structure pour operation (`input := @trait { ... }`) ---
  public inlineStructure = this.RULE("inlineStructure", () => {
    this.MANY(() => {
      this.SUBRULE(this.trait);
    });
    this.CONSUME(T.LCurly);
    this.MANY2(() => {
      this.SUBRULE(this.memberDeclaration);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });

  public simpleShape = this.RULE("simpleShape", () => {
    this.OR([
      { ALT: () => this.CONSUME(T.StringType) },
      { ALT: () => this.CONSUME(T.IntegerType) },
      { ALT: () => this.CONSUME(T.LongType) },
      { ALT: () => this.CONSUME(T.FloatType) },
      { ALT: () => this.CONSUME(T.DoubleType) },
      { ALT: () => this.CONSUME(T.BooleanType) },
      { ALT: () => this.CONSUME(T.TimestampType) },
      { ALT: () => this.CONSUME(T.BlobType) },
      { ALT: () => this.CONSUME(T.DocumentType) },
    ]);
    this.SUBRULE(this.identifierName);
  });

  public memberDeclaration = this.RULE("memberDeclaration", () => {
    this.MANY(() => {
      this.SUBRULE(this.trait);
    });
    this.SUBRULE(this.identifierName);
    this.CONSUME(T.Colon);
    this.SUBRULE(this.shapeId);
  });

  public structureShape = this.RULE("structureShape", () => {
    this.CONSUME(T.Structure);
    this.SUBRULE(this.identifierName);
    this.CONSUME(T.LCurly);
    this.MANY(() => {
      this.SUBRULE(this.memberDeclaration);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });

  public unionShape = this.RULE("unionShape", () => {
    this.CONSUME(T.Union);
    this.SUBRULE(this.identifierName);
    this.CONSUME(T.LCurly);
    this.MANY(() => {
      this.SUBRULE(this.memberDeclaration);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });

  public listShape = this.RULE("listShape", () => {
    this.CONSUME(T.List);
    this.SUBRULE(this.identifierName);
    this.CONSUME(T.LCurly);
    this.MANY(() => {
      this.SUBRULE(this.memberDeclaration);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });

  public mapShape = this.RULE("mapShape", () => {
    this.CONSUME(T.Map);
    this.SUBRULE(this.identifierName);
    this.CONSUME(T.LCurly);
    this.MANY(() => {
      this.SUBRULE(this.memberDeclaration);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });

  public enumMember = this.RULE("enumMember", () => {
    this.MANY(() => {
      this.SUBRULE(this.trait);
    });
    this.SUBRULE(this.identifierName);
    this.OPTION(() => {
      this.CONSUME(T.Equals);
      this.CONSUME(T.StringLiteral);
    });
  });

  public enumShape = this.RULE("enumShape", () => {
    this.CONSUME(T.Enum);
    this.SUBRULE(this.identifierName);
    this.CONSUME(T.LCurly);
    this.MANY(() => {
      this.SUBRULE(this.enumMember);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });

  public serviceShape = this.RULE("serviceShape", () => {
    this.CONSUME(T.Service);
    this.SUBRULE(this.identifierName);
    this.SUBRULE(this.objectNode);
  });

  public operationProperty = this.RULE("operationProperty", () => {
    this.SUBRULE(this.objectKey);
    this.OR([
      {
        ALT: () => {
          this.CONSUME(T.ColonEquals);
          this.SUBRULE(this.inlineStructure);
        },
      },
      {
        ALT: () => {
          this.CONSUME(T.Colon);
          this.SUBRULE(this.nodeValue);
        },
      },
    ]);
  });

  public operationShape = this.RULE("operationShape", () => {
    this.CONSUME(T.Operation);
    this.SUBRULE(this.identifierName);
    this.CONSUME(T.LCurly);
    this.MANY(() => {
      this.SUBRULE(this.operationProperty);
      this.OPTION(() => this.CONSUME(T.Comma));
    });
    this.CONSUME(T.RCurly);
  });
}

export const aspecParser = new AspecParser();
