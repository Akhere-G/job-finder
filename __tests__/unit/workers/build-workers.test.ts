// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { builtinModules } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildWorkers } from "@/scripts/worker-bundles";

const WORKER_NAMES = [
  "embed-jobs",
  "embedding",
  "evaluate-ingestion",
  "ingest-board",
  "ingestion",
  "extract-job-insights",
  "list-embedding-batches",
  "matching",
  "notification",
  "prepare-daily-run",
  "reconcile-notifications",
  "retention",
  "run-scheduled-search",
  "start-daily-workflow",
  "summarise-daily-run",
];
const BUNDLE_FILE = "index.mjs";
const BUNDLE_SIZE_BUDGET_BYTES = 4 * 1024 * 1024;
const BUILD_TIMEOUT_MS = 60_000;
const IMPORT_TIMEOUT_MS = 30_000;
const OPTIONAL_NATIVE_MODULES = new Set(["pg-native"]);

const MODULE_SPECIFIER_PATTERNS = [
  /^(?:import|export)\s[^;\n]*?\bfrom\s*["']([^"']+)["']/gm,
  /^import\s*["']([^"']+)["']/gm,
  /\b__require\(\s*["']([^"']+)["']\s*\)/g,
];

const NODE_BUILTINS = new Set(
  builtinModules.flatMap((name) => [name, `node:${name}`]),
);

function moduleSpecifiersIn(source: string): string[] {
  const specifiers = new Set<string>();
  for (const pattern of MODULE_SPECIFIER_PATTERNS) {
    for (const match of source.matchAll(pattern)) specifiers.add(match[1]);
  }
  return [...specifiers];
}

function bundlePath(outDir: string, name: string): string {
  return join(outDir, name, BUNDLE_FILE);
}

describe("buildWorkers", () => {
  let outDir = "";

  beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), "buzzscout-workers-"));
    await mkdir(join(outDir, "stale-worker"), { recursive: true });
    await writeFile(join(outDir, "stale-worker", BUNDLE_FILE), "stale");
    await buildWorkers({ outDir });
  }, BUILD_TIMEOUT_MS);

  afterAll(async () => {
    await rm(outDir, { recursive: true, force: true });
  });

  it("writes exactly one index.mjs per worker and removes anything left from an earlier build", async () => {
    expect((await readdir(outDir)).toSorted()).toEqual(WORKER_NAMES.toSorted());
    for (const name of WORKER_NAMES) {
      expect(await readdir(join(outDir, name))).toEqual([BUNDLE_FILE]);
    }
  });

  it("keeps every bundle inside the size budget", async () => {
    for (const name of WORKER_NAMES) {
      const { size } = await stat(bundlePath(outDir, name));
      expect(size).toBeGreaterThan(0);
      expect(size).toBeLessThan(BUNDLE_SIZE_BUDGET_BYTES);
    }
  });

  it("leaves no import that the Lambda runtime would have to resolve beyond Node's own modules", async () => {
    for (const name of WORKER_NAMES) {
      const source = await readFile(bundlePath(outDir, name), "utf8");
      const unresolved = moduleSpecifiersIn(source).filter(
        (specifier) =>
          !NODE_BUILTINS.has(specifier) &&
          !OPTIONAL_NATIVE_MODULES.has(specifier),
      );

      expect(unresolved, name).toEqual([]);
    }
  });

  it("contains no Next.js, React DOM or server-only code", async () => {
    for (const name of WORKER_NAMES) {
      const source = await readFile(bundlePath(outDir, name), "utf8");

      expect(source, name).not.toMatch(/["']next\/(?:server|headers|cache)/);
      expect(source, name).not.toContain("react-dom");
      expect(source, name).not.toMatch(/["']server-only["']/);
    }
  });

  it.each(WORKER_NAMES)(
    "%s can be imported with an empty environment and exports a handler function",
    (name) => {
      const url = pathToFileURL(bundlePath(outDir, name)).href;
      const script = `const module = await import(${JSON.stringify(url)}); process.stdout.write(typeof module.handler);`;

      const output = execFileSync(
        process.execPath,
        ["--input-type=module", "-e", script],
        { env: { NODE_ENV: "production" }, encoding: "utf8" },
      );

      expect(output).toBe("function");
    },
    IMPORT_TIMEOUT_MS,
  );
});
