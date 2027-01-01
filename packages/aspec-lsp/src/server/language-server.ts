import { formatAspec } from "@aspec-lang/aspec-model";
import { TextDocument } from "vscode-languageserver-textdocument";
import {
  createConnection,
  MarkupKind,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
  type Connection,
  type InitializeParams,
  type InitializeResult,
} from "vscode-languageserver/node";
import { provideBuildConfigCompletions, provideCompletions } from "../completion";
import { resolveTraitMemberDefinition, SymbolResolver } from "../navigation";
import { WorkspaceController } from "../workspace";

export class AspecLanguageServer {
  public readonly connection: Connection;
  public readonly documents: TextDocuments<TextDocument>;
  public readonly workspace: WorkspaceController;

  public constructor(connection = createConnection(ProposedFeatures.all)) {
    this.connection = connection;
    this.documents = new TextDocuments(TextDocument);
    this.workspace = new WorkspaceController(this.connection);
    this.registerHandlers();
  }

  private registerHandlers(): void {
    this.connection.onInitialize((params: InitializeParams): InitializeResult => {
      const roots = params.workspaceFolders?.length
        ? params.workspaceFolders.map((f) => this.workspace.uriToFileId(f.uri))
        : params.rootUri
          ? [this.workspace.uriToFileId(params.rootUri)]
          : [];
      this.workspace.setRoots(roots);

      return {
        capabilities: {
          textDocumentSync: TextDocumentSyncKind.Full,
          definitionProvider: true,
          documentFormattingProvider: true,
          hoverProvider: true,
          completionProvider: {
            triggerCharacters: ["@", "#", ".", ":", "(", "[", "$"],
          },
        },
      };
    });

    this.connection.onInitialized(async () => {
      await this.workspace.initialize(() => this.documents.all());
    });

    this.connection.onDidChangeWatchedFiles(async (params) => {
      await this.workspace.handleWatchedChanges(params.changes);
    });

    this.documents.onDidOpen((event) => {
      this.workspace.markOpen(event.document.uri);
      this.workspace.validateDocument(event.document);
    });

    this.documents.onDidChangeContent((event) => {
      this.workspace.validateDocument(event.document);
    });

    this.documents.onDidClose((event) => {
      this.workspace.markClosed(event.document.uri);
    });

    this.connection.onDocumentFormatting((params) => {
      const doc = this.documents.get(params.textDocument.uri);
      if (!doc || !doc.uri.endsWith(".aspec")) return [];

      const original = doc.getText();
      const formatted = formatAspec(original, { indentSize: params.options.tabSize });
      if (formatted === original) return [];
      return [{ range: { start: { line: 0, character: 0 }, end: doc.positionAt(original.length) }, newText: formatted }];
    });

    this.connection.onDefinition((params) => {
      const doc = this.documents.get(params.textDocument.uri);
      if (!doc) return null;

      const fileId = this.workspace.uriToFileId(params.textDocument.uri);
      if (fileId.endsWith("aspec.build.yaml")) return null;

      const session = this.workspace.sessionFor(fileId);
      const member = resolveTraitMemberDefinition(doc, fileId, params.position, session);
      if (member !== undefined) return member;

      const shape = SymbolResolver.resolveAt(doc, fileId, params.position, session);
      if (!shape) return null;

      return SymbolResolver.toLspLocation(shape, session.isReadonlyFile(shape.source.file ?? "")) ?? null;
    });

    this.connection.onHover((params) => {
      const doc = this.documents.get(params.textDocument.uri);
      if (!doc) return null;

      const fileId = this.workspace.uriToFileId(params.textDocument.uri);
      if (fileId.endsWith("aspec.build.yaml")) return null;

      const shape = SymbolResolver.resolveAt(doc, fileId, params.position, this.workspace.sessionFor(fileId));
      if (!shape) return null;

      return {
        contents: {
          kind: MarkupKind.Markdown,
          value: SymbolResolver.formatHoverMarkdown(shape),
        },
      };
    });

    this.connection.onCompletion((params) => {
      const doc = this.documents.get(params.textDocument.uri);
      if (!doc) return [];

      const fileId = this.workspace.uriToFileId(params.textDocument.uri);
      if (fileId.endsWith("aspec.build.yaml")) {
        return provideBuildConfigCompletions(doc, params.position, this.workspace.codegensFor(fileId));
      }

      return provideCompletions(doc, fileId, params.position, this.workspace.sessionFor(fileId));
    });

    this.connection.onRequest("aspec/readVirtualFile", (uri: string) => {
      const fileId = this.workspace.uriToFileId(uri);
      return this.workspace.sessionFor(fileId).getReadonlyContent(fileId) ?? "";
    });
  }

  public listen(): void {
    this.documents.listen(this.connection);
    this.connection.listen();
  }
}
