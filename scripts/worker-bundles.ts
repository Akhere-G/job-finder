import { rm } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";

const WORKER_NAMES = [
  "embedding",
  "ingestion",
  "matching",
  "notification",
  "prepare-daily-run",
  "ingest-board",
  "evaluate-ingestion",
  "extract-job-insights",
  "list-embedding-batches",
  "embed-jobs",
  "run-scheduled-search",
  "reconcile-notifications",
  "retention",
  "summarise-daily-run",
  "start-daily-workflow",
];
const BUNDLE_FILE_NAME = "index.mjs";
const NODE_TARGET = "node24";
const SERVER_ONLY_CONDITION = "react-server";
const OPTIONAL_NATIVE_MODULES = ["pg-native"];
const REQUIRE_SHIM =
  'import { createRequire as createWorkerRequire } from "node:module"; const require = createWorkerRequire(import.meta.url);';

type BuildWorkersOptions = {
  outDir: string;
};

async function buildWorker(name: string, outDir: string): Promise<void> {
  await build({
    entryPoints: [join("workers", `${name}.ts`)],
    outfile: join(outDir, name, BUNDLE_FILE_NAME),
    bundle: true,
    format: "esm",
    platform: "node",
    target: NODE_TARGET,
    conditions: [SERVER_ONLY_CONDITION],
    external: OPTIONAL_NATIVE_MODULES,
    banner: { js: REQUIRE_SHIM },
    sourcemap: false,
    minify: false,
    logLevel: "warning",
  });
}

export async function buildWorkers({
  outDir,
}: BuildWorkersOptions): Promise<void> {
  await rm(outDir, { recursive: true, force: true });
  for (const name of WORKER_NAMES) {
    await buildWorker(name, outDir);
  }
}

export { WORKER_NAMES };
