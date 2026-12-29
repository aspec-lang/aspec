import type { CodegenConstructor } from "@aspec-lang/aspec-codegen";
import type { TraitConstructor } from "@aspec-lang/aspec-model";

export interface AspecPlugin {
  readonly id: string;
  readonly preludeFiles?: readonly string[];
  readonly traits?: readonly TraitConstructor[];
  readonly codegens?: readonly CodegenConstructor[];
}

export function definePlugin(plugin: AspecPlugin): AspecPlugin {
  return plugin;
}
