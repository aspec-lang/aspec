import { definePlugin } from "@aspec-lang/aspec-build";
import { resolve } from "node:path";
import { traits } from "./traits";

export * from "./traits";

export default definePlugin({
  id: "aspec-http",
  preludeFiles: [resolve(import.meta.dir, "../resources/rpc.aspec")],
  traits: traits,
});
