import { AspecError, AspecErrors } from "@aspec-lang/aspec-utils";
import { relative } from "node:path";

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const CYAN = "\x1b[36m";

export function formatLocation(err: AspecError, rootDir: string): string {
  const loc = err.location;
  if (!loc?.file) {
    return loc ? `${loc.line}:${loc.column}` : "";
  }
  const relPath = loc.file.includes("://") ? loc.file : relative(rootDir, loc.file) || loc.file;
  return `${relPath}:${loc.line}:${loc.column}`;
}

export function printError(err: AspecError, rootDir: string): void {
  const loc = formatLocation(err, rootDir);
  const where = loc ? `${CYAN}${loc}${RESET} ` : "";
  console.error(`  ${RED}✖${RESET} ${where}${DIM}[${err.code}]${RESET} ${err.message}`);
}

export function printUnknownError(err: unknown, rootDir: string): void {
  if (err instanceof AspecErrors) {
    for (const sub of err.errors) {
      if (sub instanceof AspecError) {
        printError(sub, rootDir);
      } else {
        console.error(`  ${RED}✖${RESET} ${sub instanceof Error ? sub.message : String(sub)}`);
      }
    }
    return;
  }

  if (err instanceof AspecError) {
    printError(err, rootDir);
    return;
  }

  console.error(`  ${RED}✖${RESET} ${err instanceof Error ? err.message : String(err)}`);
}

export function printSuccess(message: string, durationMs?: number): void {
  const timing = durationMs !== undefined ? ` ${DIM}(${durationMs.toFixed(0)} ms)${RESET}` : "";
  console.log(`${GREEN}✓${RESET} ${BOLD}${message}${RESET}${timing}`);
}

export function printInfo(message: string): void {
  console.log(`${CYAN}ℹ${RESET} ${message}`);
}
