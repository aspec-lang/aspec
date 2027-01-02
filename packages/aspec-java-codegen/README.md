# @aspec-lang/java-codegen

```yaml
dependencies:
  - "@aspec-lang/plugin-http"
  - "@aspec-lang/java-codegen"
plugins:
  aspec-java:
    basePackage: "com.baali.market" # package of your @SpringBootApplication class
    target: "spring-modulith" # java | spring-boot | spring-modulith
    validation: "hybrid" # jakarta | value-objects | hybrid
```

Run `bunx aspec build --clean`, then add `build/aspec/java` to your sources (Maven):

```xml
<plugin>
  <groupId>org.codehaus.mojo</groupId>
  <artifactId>build-helper-maven-plugin</artifactId>
  <executions><execution>
    <phase>generate-sources</phase>
    <goals><goal>add-source</goal></goals>
    <configuration><sources><source>${project.basedir}/build/aspec/java</source></sources></configuration>
  </execution></executions>
</plugin>
```

Dependencies: `spring-boot-starter-webmvc`, `spring-boot-starter-validation`,
`spring-modulith-starter-core`, `spring-modulith-events-api`. To send events to Kafka,
add `spring-modulith-events-kafka` and `spring-modulith-starter-jpa`.

Your code: implement `…Operations` with a `@Service` in your own source folder, and publish
events with `ApplicationEventPublisher` inside a transaction.

| To change                      | File              |
| :----------------------------- | :---------------- |
| Aspec type to Java type        | `src/types.ts`    |
| A constraint                   | `src/rules.ts`    |
| Records, enums, unions         | `src/model.ts`    |
| Service interfaces, exceptions | `src/api.ts`      |
| Controllers                    | `src/web.ts`      |
| Events                         | `src/events.ts`   |
| Modules                        | `src/modulith.ts` |

## Not generated

Security (`@auth`), output headers, streaming, idempotency, rate limits.
A CloudEvent `id` is random unless the event has an `@idempotencyKey` member, so add one
if consumers must detect redeliveries.
