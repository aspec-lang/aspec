import { definePlugin } from "@aspec-lang/aspec-build";
import { ThriftCodegen } from "./thrift.codegen";

export * from "./thrift.codegen";

export default definePlugin({ id: "aspec-thrift", codegens: [ThriftCodegen] });
