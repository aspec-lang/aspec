import { Prelude, type CursorContext, type DocumentInfo } from "@aspec-lang/aspec-model";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { CompletionItemKind, InsertTextFormat, TextEdit, type Command, type CompletionItem } from "vscode-languageserver/node";
import type { CompletionCatalog, ShapeInfo } from "./catalog";

export const RETRIGGER: Command = { title: "Suggérer", command: "editor.action.triggerSuggest" };

export interface ItemSpec {
  readonly label: string;
  readonly kind: CompletionItemKind;
  readonly text?: string;
  readonly snippet?: boolean;
  readonly detail?: string;
  readonly sort?: string;
  readonly filter?: string;
  readonly retrigger?: boolean;
  readonly extraEdits?: TextEdit[];
}

export interface ShapeItemOptions {
  readonly suffix?: string;
  readonly rank?: string;
}

export class CompletionRequest {
  public constructor(
    public readonly textDocument: TextDocument,
    public readonly document: DocumentInfo,
    public readonly cursor: CursorContext,
    public readonly catalog: CompletionCatalog,
  ) {}

  public item(spec: ItemSpec): CompletionItem {
    const range = {
      start: this.textDocument.positionAt(this.cursor.replaceStart),
      end: this.textDocument.positionAt(this.cursor.offset),
    };
    return {
      label: spec.label,
      kind: spec.kind,
      detail: spec.detail,
      sortText: `${spec.sort ?? "5"}_${spec.label}`,
      filterText: spec.filter ?? spec.label,
      textEdit: TextEdit.replace(range, spec.text ?? spec.label),
      insertTextFormat: spec.snippet ? InsertTextFormat.Snippet : InsertTextFormat.PlainText,
      command: spec.retrigger ? RETRIGGER : undefined,
      additionalTextEdits: spec.extraEdits,
    };
  }

  public shapeItem(shape: ShapeInfo, options: ShapeItemOptions = {}): CompletionItem {
    const { catalog, cursor } = this;
    const qualified = /[.#]/.test(cursor.prefix);
    const resolvesByName = catalog.resolve(shape.name) === shape.id;
    const nameIsFree = !catalog.get(catalog.resolve(shape.name)) && !catalog.imports.has(shape.name);
    const extraEdits = !qualified && !resolvesByName && nameIsFree ? this.importEdit(shape.id) : undefined;

    const short = !qualified && (resolvesByName || extraEdits !== undefined);
    const insert = short ? shape.name : shape.id;
    const rank = shape.namespace === catalog.namespace ? "0" : shape.namespace === Prelude.namespace ? "2" : extraEdits || !short ? "3" : "1";

    return this.item({
      label: insert,
      kind: shapeKind(shape),
      text: insert + (options.suffix ?? ""),
      snippet: options.suffix !== undefined,
      retrigger: options.suffix !== undefined,
      detail: extraEdits ? `${shape.kind} — ajoute « use ${shape.id} »` : `${shape.kind} — ${shape.id}`,
      filter: qualified ? shape.id : shape.name,
      sort: `${options.rank ?? ""}${rank}`,
      extraEdits,
    });
  }

  private importEdit(id: string): TextEdit[] | undefined {
    const lastUse = this.document.uses.at(-1);
    const anchor = lastUse?.end ?? this.document.namespaceEnd;
    if (anchor === undefined || anchor >= this.cursor.replaceStart) return undefined;
    return [TextEdit.insert(this.textDocument.positionAt(anchor), `${lastUse ? "\n" : "\n\n"}use ${id}`)];
  }
}

export function shapeKind(shape: ShapeInfo): CompletionItemKind {
  switch (shape.kind) {
    case "structure":
    case "union":
      return CompletionItemKind.Struct;
    case "enum":
      return CompletionItemKind.Enum;
    case "service":
      return CompletionItemKind.Interface;
    case "operation":
      return CompletionItemKind.Method;
    default:
      return CompletionItemKind.TypeParameter;
  }
}
