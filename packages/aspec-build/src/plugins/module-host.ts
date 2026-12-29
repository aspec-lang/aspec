import * as codegen from "@aspec-lang/aspec-codegen";
import * as model from "@aspec-lang/aspec-model";
import * as utils from "@aspec-lang/aspec-utils";
import * as config from "../config";
import * as engine from "../engine";
import * as plugin from "./plugin";

export class ModuleHost {
  private static readonly $modules = new Map<string, object>();
  private static $installed = false;

  private constructor() {}

  public static ensureInitialized(): void {
    if (this.$installed) return;
    this.$installed = true;

    this.registerModule("@aspec-lang/aspec-build", { ...config, ...plugin, ...engine });
    this.registerModule("@aspec-lang/aspec-codegen", codegen);
    this.registerModule("@aspec-lang/aspec-model", model);
    this.registerModule("@aspec-lang/aspec-utils", utils);
  }

  public static registerModule(specifier: string, exportsObj: object): void {
    if (specifier.startsWith(".") || specifier.startsWith("/")) return;
    if (this.$modules.has(specifier)) return;
    this.$modules.set(specifier, exportsObj);

    Bun.plugin({
      name: `aspec-shared:${specifier}`,
      setup(builder) {
        builder.module(specifier, () => ({
          exports: { ...exportsObj },
          loader: "object",
        }));
      },
    });
  }
}
