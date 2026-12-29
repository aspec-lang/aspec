import { signal, type SourceLocation, type WritableSignal } from "@aspec-lang/aspec-utils";
import type { Trait } from "../traits";
import type { ShapeId } from "./id";
import type { MemberShape } from "./member-shape";
import { Shape } from "./shape";

export abstract class AggregateShape extends Shape {
  private readonly $members: WritableSignal<ReadonlyMap<string, MemberShape>>;

  protected constructor(id: ShapeId, members: Iterable<MemberShape> = [], traits?: Iterable<Trait>, source?: SourceLocation) {
    super(id, traits, source);
    this.$members = signal(this.buildMemberMap(members));
  }

  private buildMemberMap(members: Iterable<MemberShape>): ReadonlyMap<string, MemberShape> {
    const map = new Map<string, MemberShape>();
    for (const member of members) {
      map.set(member.memberName, member);
    }
    return map;
  }

  public get members(): ReadonlyMap<string, MemberShape> {
    return this.$members.get();
  }

  public setMembers(members: Iterable<MemberShape>): void {
    this.$members.set(this.buildMemberMap(members));
  }

  public getMember(name: string): MemberShape | undefined {
    return this.$members.get().get(name);
  }

  public hasMember(name: string): boolean {
    return this.$members.get().has(name);
  }
}
