import { definePlugin } from "@aspec-lang/aspec-build";
import { JavaCodegen } from "./java.codegen";

export * from "./java.codegen";

export default definePlugin({ id: "aspec-java", codegens: [JavaCodegen] });
