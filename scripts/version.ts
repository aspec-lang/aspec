// bun run version:set 0.2.6   -> writes the version everywhere
// bun run version:check       -> fails if something is out of sync

const ROOT = "package.json";
const LOCK = "bun.lock";
const VERSION_FIELD = /^(\s*"version"\s*:\s*")([^"]*)(")/m;
const LOCK_VERSIONS = /("packages\/[^"]+":\s*\{\s*"name":\s*"[^"]+",\s*"version":\s*")([^"]*)(")/g;

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

async function packageFiles(): Promise<string[]> {
  const files = ["editors/vscode/package.json"];
  for await (const file of new Bun.Glob("packages/*/package.json").scan(".")) files.push(file);
  return [ROOT, ...files.sort()];
}

async function readVersion(file: string): Promise<string | undefined> {
  return (await Bun.file(file).text()).match(VERSION_FIELD)?.[2];
}

async function set(version: string | undefined) {
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) fail("Usage: bun run version:set 1.2.3");

  const files = await packageFiles();
  for (const file of files) {
    if ((await readVersion(file)) === undefined) fail(`${file} has no "version" field. Add one first.`);
  }
  for (const file of files) {
    const text = await Bun.file(file).text();
    await Bun.write(file, text.replace(VERSION_FIELD, `$1${version}$3`));
  }

  // bun.lock gives the version used to replace "workspace:*" at publish time.
  const lock = await Bun.file(LOCK).text();
  await Bun.write(LOCK, lock.replace(LOCK_VERSIONS, `$1${version}$3`));

  console.log(`✓ Version ${version} written to ${files.length} package.json files and ${LOCK}`);
}

async function check() {
  const expected = await readVersion(ROOT);
  if (!expected) fail(`${ROOT} has no "version" field.`);

  const errors: string[] = [];
  const files = await packageFiles();
  for (const file of files) {
    const found = await readVersion(file);
    if (found !== expected) errors.push(`${file}: ${found ?? "no version"}`);
  }

  const locked = [...(await Bun.file(LOCK).text()).matchAll(LOCK_VERSIONS)];
  const packageCount = files.filter((file) => file.startsWith("packages/")).length;
  if (locked.length !== packageCount || locked.some((match) => match[2] !== expected)) {
    errors.push(`${LOCK}: workspace versions are out of date`);
  }

  if (errors.length > 0) {
    fail(`Expected version ${expected}:\n  ${errors.join("\n  ")}\nFix with: bun run version:set ${expected}`);
  }

  const { GITHUB_REF_TYPE, GITHUB_REF_NAME } = process.env;
  if (GITHUB_REF_TYPE === "tag" && GITHUB_REF_NAME !== `v${expected}`) {
    fail(`Tag ${GITHUB_REF_NAME} does not match version ${expected} (expected v${expected}).`);
  }

  console.log(`✓ All versions are ${expected}`);
}

const [command, argument] = Bun.argv.slice(2);
if (command === "set") await set(argument);
else if (command === "check") await check();
else fail("Usage: bun scripts/version.ts set <version> | check");
