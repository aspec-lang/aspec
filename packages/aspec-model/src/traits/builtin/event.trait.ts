import { AspecErrors, AspecValidationError, type SourceLocation } from "@aspec-lang/aspec-utils";
import { Prelude, type ModelSession } from "../../model";
import { ObjectNode, type Node } from "../../nodes";
import { OperationShape, StructureShape, type Shape } from "../../shapes";
import { Trait } from "../trait";
import { RequiredTrait } from "./required.trait";

export type EventScopeValue = "domain" | "integration";

const EVENT_NAME_REGEX = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9_]*)+$/;

export class EventTrait extends Trait {
  public static readonly id = Prelude.id("event");
  public readonly id = EventTrait.id;
  public readonly name: string;
  public readonly version: number;
  public readonly scope: EventScopeValue;
  private readonly rawNode: Node;

  public constructor(config: { name: string; version?: number; scope?: EventScopeValue }, rawNode: Node, source: SourceLocation) {
    super(source);
    this.name = config.name;
    this.version = config.version ?? 1;
    this.scope = config.scope ?? "integration";
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): EventTrait {
    if (!node.isObjectNode()) {
      return new EventTrait({ name: "" }, node, source);
    }
    const nameNode = node.getMember("name");
    const versionNode = node.getMember("version");
    const scopeNode = node.getMember("scope");

    const name = nameNode?.isStringNode() ? nameNode.value : "";
    const version = versionNode?.isNumberNode() ? versionNode.value : undefined;
    const scope = (scopeNode?.isStringNode() ? scopeNode.value : undefined) as EventScopeValue | undefined;

    return new EventTrait({ name, version, scope }, node, source);
  }

  public override toNode(): Node {
    return this.rawNode ?? new ObjectNode([], this.source);
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (!(target instanceof StructureShape)) return;

    if (!EVENT_NAME_REGEX.test(this.name)) {
      throw new AspecValidationError(
        `Invalid event name "${this.name}" in @event on "${target.id.toString()}". Expected dot-separated lowercase segments (e.g. "order.paid").`,
        { code: "INVALID_EVENT_NAME", location: this.source },
      );
    }

    if (!Number.isInteger(this.version) || this.version < 1) {
      throw new AspecValidationError(`Invalid event version (${this.version}) in @event on "${target.id.toString()}". Expected an integer >= 1.`, {
        code: "INVALID_EVENT_VERSION",
        location: this.source,
      });
    }

    if (target.members.size === 0) {
      throw new AspecValidationError(`Event structure "${target.id.toString()}" marked @event("${this.name}") must declare at least one payload member.`, {
        code: "EMPTY_EVENT_PAYLOAD",
        location: this.source,
      });
    }

    const errors: AspecValidationError[] = [];
    const orderingKeyId = Prelude.id("orderingKey");
    const inputOnlyId = Prelude.id("inputOnly");
    const outputOnlyId = Prelude.id("outputOnly");
    let orderingKeyCount = 0;

    for (const member of target.members.values()) {
      if (member.hasTrait(inputOnlyId) || member.hasTrait(outputOnlyId)) {
        errors.push(
          new AspecValidationError(`Event member "${member.id.toString()}" cannot use @inputOnly or @outputOnly (events are immutable facts).`, {
            code: "INVALID_EVENT_MEMBER_TRAIT",
            location: member.source,
          }),
        );
      }

      if (member.hasTrait(orderingKeyId)) {
        orderingKeyCount++;
        if (orderingKeyCount > 1) {
          errors.push(
            new AspecValidationError(`Event "${target.id.toString()}" cannot declare more than one "@orderingKey" member.`, {
              code: "MULTIPLE_ORDERING_KEYS",
              location: member.source,
            }),
          );
        }
        if (!member.hasTrait(RequiredTrait)) {
          errors.push(
            new AspecValidationError(`Ordering key member "${member.id.toString()}" on @event "${target.id.toString()}" must also have "@required".`, {
              code: "ORDERING_KEY_NOT_REQUIRED",
              location: member.source,
            }),
          );
        }
      }
    }

    for (const other of session.getAllShapes().values()) {
      if (other === target || !(other instanceof StructureShape)) continue;
      const otherEvent = other.getTrait(EventTrait);
      if (!otherEvent) continue;

      if (otherEvent.name === this.name && otherEvent.version === this.version) {
        errors.push(
          new AspecValidationError(
            `Duplicate @event(name: "${this.name}", version: ${this.version}) on "${target.id.toString()}" (already declared on "${other.id.toString()}").`,
            { code: "DUPLICATE_EVENT_NAME", location: this.source },
          ),
        );
      }
    }

    if (errors.length === 1) throw errors[0]!;
    if (errors.length > 1) throw new AspecErrors(errors);
  }
}

export class PublishesTrait extends Trait {
  public static readonly id = Prelude.id("publishes");
  public readonly id = PublishesTrait.id;
  public readonly events: readonly string[];
  private readonly rawNode: Node;

  public constructor(events: readonly string[], rawNode: Node, source: SourceLocation) {
    super(source);
    this.events = Object.freeze([...events]);
    this.rawNode = rawNode;
  }

  public static fromNode(node: Node, source: SourceLocation): PublishesTrait {
    const events = node.isArrayNode() ? node.elements.filter((el) => el.isStringNode()).map((el) => el.value) : [];
    return new PublishesTrait(events, node, source);
  }

  public override toNode(): Node {
    return this.rawNode;
  }

  public override validateShape(target: Shape, session: ModelSession): void {
    if (!(target instanceof OperationShape)) return;

    const hostFile = target.source.file ?? "";
    for (const rawEventRef of this.events) {
      const eventShape = session.resolveInFile(hostFile, rawEventRef);
      if (!eventShape) continue;

      if (!(eventShape instanceof StructureShape) || !eventShape.hasTrait(EventTrait)) {
        throw new AspecValidationError(
          `Shape "${eventShape.id.toString()}" in @publishes on "${target.id.toString()}" must be a structure marked with "@event".`,
          { code: "PUBLISHED_SHAPE_NOT_AN_EVENT", location: this.source },
        );
      }
    }
  }
}
