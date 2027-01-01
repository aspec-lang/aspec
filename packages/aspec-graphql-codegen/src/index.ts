import { definePlugin } from "@aspec-lang/aspec-build";
import { GraphqlCodegen } from "./graphql.codegen";

export * from "./graphql.codegen";

export default definePlugin({ id: "aspec-graphql", codegens: [GraphqlCodegen] });
