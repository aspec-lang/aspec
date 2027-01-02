import type { ServiceShape, StructureShape } from "@aspec-lang/aspec-model";

export interface ServiceEvent {
  readonly shape: StructureShape;
  readonly type: string;
  readonly version: number;
  readonly scope: "domain" | "integration";
  readonly envelopeName?: string;
}

/** CloudEvents 1.0 attributes of the envelope, in field order. `data` comes last. */
export const CLOUD_EVENT_ATTRIBUTES: readonly (readonly [name: string, required: boolean])[] = [
  ["id", true],
  ["source", true],
  ["specversion", true],
  ["type", true],
  ["datacontenttype", false],
  ["subject", false],
  ["time", false],
];

export function serviceEvents(service: ServiceShape): ServiceEvent[] {
  return service.events.flatMap((ref) => {
    const shape = ref.target as StructureShape | undefined;
    const node = shape?.getTrait("aspec.prelude#event")?.toNode();
    if (!shape || !node?.isObjectNode()) return [];

    const { name, version = 1, scope = "integration" } = node.toJson() as { name: string; version?: number; scope?: ServiceEvent["scope"] };
    return [
      {
        shape,
        version,
        scope,
        type: version > 1 ? `${name}.v${version}` : name,
        envelopeName: scope === "integration" ? `${shape.id.name}CloudEvent` : undefined,
      },
    ];
  });
}

export function cloudEventConstants(type: string): Record<string, string> {
  return { specversion: "1.0", type, datacontenttype: "application/json" };
}
