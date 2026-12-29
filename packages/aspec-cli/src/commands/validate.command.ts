import { AspecWorkspace } from "@aspec-lang/aspec-build";
import { printError, printSuccess, printUnknownError } from "../ui/reporter";

export async function runValidateCommand(rootDir: string): Promise<number> {
  const start = performance.now();

  try {
    const workspace = await AspecWorkspace.create({ rootDir });
    const result = await workspace.build();

    if (result.errors.length > 0) {
      for (const err of result.errors) {
        printError(err, workspace.rootDir);
      }
      return 1;
    }

    printSuccess("Model is valid (0 errors)", performance.now() - start);
    return 0;
  } catch (err) {
    printUnknownError(err, rootDir);
    return 1;
  }
}
