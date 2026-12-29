import type { SourceLocation } from "@aspec-lang/aspec-utils";
import { Node } from "./node";

export class ObjectNode extends Node {
  public readonly type = "object" as const;
  public readonly members: ReadonlyMap<string, Node>;

  public constructor(entries: Iterable<readonly [string, Node]> = [], source?: SourceLocation) {
    super(source);
    this.members = new Map(entries);
  }

  public getMember(key: string): Node | undefined {
    return this.members.get(key);
  }

  public hasMember(key: string): boolean {
    return this.members.has(key);
  }

  public override toJson(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of this.members) {
      result[key] = value.toJson();
    }
    return result;
  }
}
