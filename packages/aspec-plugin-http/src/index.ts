import { definePlugin } from "@aspec-lang/aspec-build";
import { resolve } from "node:path";
import { traits } from "./traits";

export * from "./traits";
export * from "./binding";

export default definePlugin({
  id: "aspec-http",
  preludeFiles: [resolve(import.meta.dir, "../resources/http.aspec")],
  traits: traits,
});
