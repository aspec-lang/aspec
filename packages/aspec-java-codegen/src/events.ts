import { cloudEventConstants, type ServiceEvent } from "@aspec-lang/aspec-codegen";
import { identifier, type JavaContext } from "./context";
import { JavaFile, q } from "./java-file";
import { emitRecord } from "./model";

const memberWith = (event: ServiceEvent, trait: string) => [...event.shape.members.values()].find((m) => m.hasTrait(`aspec.prelude#${trait}`));

export function emitEvent(event: ServiceEvent, ctx: JavaContext): void {
  const key = memberWith(event, "orderingKey");

  emitRecord(event.shape, ctx, (file) => {
    if (!ctx.modulith || !event.envelopeName) return [];
    const target = key ? `${event.type}::#{#this.${identifier(key.memberName, key)}()}` : event.type;
    return [`@${file.use("org.springframework.modulith.events.Externalized")}(${q(target)})`];
  });

  if (!event.envelopeName) return;

  const name = event.envelopeName;
  const data = event.shape.id.name;
  const file = new JavaFile(ctx.packageOf(event.shape), name);
  const constants = cloudEventConstants(event.type);
  const id = memberWith(event, "idempotencyKey");
  const uuid = file.use("java.util.UUID");
  const instant = file.use("java.time.Instant");

  ctx.emit(
    file,
    `public record ${name}(
        String id, String source, String specversion, String type, String datacontenttype, String subject, String time, ${data} data) {

    public static final String SPECVERSION = ${q(constants.specversion)};
    public static final String TYPE = ${q(constants.type)};
    public static final String DATA_CONTENT_TYPE = ${q(constants.datacontenttype)};

    public ${name} {
        if (!SPECVERSION.equals(specversion) || !TYPE.equals(type) || !DATA_CONTENT_TYPE.equals(datacontenttype)) {
            throw new IllegalArgumentException("Wrong CloudEvents constants for ${name}");
        }
    }

    public static ${name} of(${data} data) {
        return new ${name}(${id ? `String.valueOf(data.${id.memberName}())` : `${uuid}.randomUUID().toString()`},
                ${q(`/${ctx.module(event.shape.id.namespace)}`)}, SPECVERSION, TYPE, DATA_CONTENT_TYPE,
                ${key ? `String.valueOf(data.${key.memberName}())` : "null"}, ${instant}.now().toString(), data);
    }
}`,
  );
}

/** One configuration bean, in its own module so that no module depends on it. */
export function emitExternalization(events: readonly ServiceEvent[], ctx: JavaContext): void {
  const integration = events.filter((e) => e.envelopeName);
  if (!ctx.modulith || integration.length === 0) return;

  const file = new JavaFile(`${ctx.base}.messaging`, "EventExternalizationConfig");
  const configuration = file.use("org.springframework.context.annotation.Configuration");
  const bean = file.use("org.springframework.context.annotation.Bean");
  const externalization = file.use("org.springframework.modulith.events.EventExternalizationConfiguration");
  const mappings = integration.map((e) => {
    const payload = file.use(ctx.fqcn(e.shape));
    const envelope = file.use(`${ctx.packageOf(e.shape)}.${e.envelopeName}`);
    return `                .mapping(${payload}.class, ${envelope}::of)`;
  });

  ctx.emit(
    file,
    `@${configuration}
class EventExternalizationConfig {
    @${bean}
    ${externalization} eventExternalizationConfiguration() {
        return ${externalization}.externalizing()
                .select(${externalization}.annotatedAsExternalized())
${mappings.join("\n")}
                .build();
    }
}`,
  );
}
