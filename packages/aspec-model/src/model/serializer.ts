import { AggregateShape, EnumShape, MemberShape, OperationShape, ServiceShape, type Shape } from "../shapes";
import { Prelude } from "./prelude";
import type { ModelSession } from "./session";

export interface SerializedMember {
  readonly target: string;
  readonly traits?: Record<string, unknown>;
}

export interface SerializedShape {
  readonly type: string;
  readonly traits?: Record<string, unknown>;
  readonly members?: Record<string, SerializedMember>;
  readonly input?: { readonly target: string };
  readonly output?: { readonly target: string };
  readonly errors?: readonly { readonly target: string }[];
  readonly version?: string;
  readonly operations?: readonly { readonly target: string }[];
  readonly events?: readonly { readonly target: string }[];
}

export interface SerializedModel {
  readonly aspec: string;
  readonly shapes: Record<string, SerializedShape>;
}

function serializeTraits(shape: Shape): Record<string, unknown> | undefined {
  if (shape.traits.size === 0) return undefined;
  const traits: Record<string, unknown> = {};
  for (const [id, trait] of shape.traits) {
    traits[id] = trait.toNode().toJson();
  }
  return traits;
}

function serializeShape(shape: Shape): SerializedShape {
  const traits = serializeTraits(shape);

  if (shape instanceof EnumShape) {
    const members: Record<string, SerializedMember> = {};
    for (const entry of shape.entries.values()) {
      const entryTraits: Record<string, unknown> = {
        [Prelude.id("enumValue").toString()]: entry.value,
      };
      for (const t of entry.traits) {
        entryTraits[t.id.toString()] = t.toNode().toJson();
      }
      members[entry.name] = {
        target: Prelude.id("Unit").toString(),
        traits: entryTraits,
      };
    }
    return { type: "enum", ...(traits ? { traits } : {}), members };
  }

  if (shape instanceof AggregateShape) {
    const members: Record<string, SerializedMember> = {};
    for (const member of shape.members.values()) {
      const memberTraits = serializeTraits(member);
      members[member.memberName] = {
        target: member.target.id.toString(),
        ...(memberTraits ? { traits: memberTraits } : {}),
      };
    }
    return { type: shape.type, ...(traits ? { traits } : {}), members };
  }

  if (shape instanceof OperationShape) {
    return {
      type: "operation",
      ...(traits ? { traits } : {}),
      ...(shape.input ? { input: { target: shape.input.id.toString() } } : {}),
      ...(shape.output ? { output: { target: shape.output.id.toString() } } : {}),
      ...(shape.errors.length > 0 ? { errors: shape.errors.map((e) => ({ target: e.id.toString() })) } : {}),
    };
  }

  if (shape instanceof ServiceShape) {
    return {
      type: "service",
      version: shape.version,
      ...(traits ? { traits } : {}),
      ...(shape.operations.length > 0 ? { operations: shape.operations.map((o) => ({ target: o.id.toString() })) } : {}),
      ...(shape.events.length > 0 ? { events: shape.events.map((e) => ({ target: e.id.toString() })) } : {}),
    };
  }

  return {
    type: shape.type,
    ...(traits ? { traits } : {}),
  };
}

export interface SerializeModelOptions {
  readonly edition?: string;
  readonly includePrelude?: boolean;
}

export function serializeModel(session: ModelSession, options: SerializeModelOptions = {}): SerializedModel {
  const shapes: Record<string, SerializedShape> = {};

  for (const [id, shape] of session.getAllShapes()) {
    // Les MemberShape sont déjà embarqués dans leur AggregateShape parent
    if (shape instanceof MemberShape) continue;
    if (!options.includePrelude && shape.id.namespace === Prelude.namespace) continue;

    shapes[id] = serializeShape(shape);
  }

  return {
    aspec: options.edition ?? "2026",
    shapes,
  };
}
