import { definePlugin } from "@aspec-lang/aspec-build";
import { OpenapiCodegen } from "./openapi.codegen";

export * from "./dialect";
export * from "./openapi.codegen";
export * from "./shared";

export default definePlugin({
  id: "aspec-openapi",
  codegens: [OpenapiCodegen],
});
