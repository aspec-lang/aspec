import { definePlugin } from "@aspec-lang/aspec-build";
import { ProtobufCodegen } from "./protobuf.codegen";

export * from "./dialect";
export * from "./protobuf.codegen";
export * from "./shared";

export default definePlugin({
  id: "aspec-protobuf",
  codegens: [ProtobufCodegen],
});
