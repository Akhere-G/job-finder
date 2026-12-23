import { buildWorkers } from "./worker-bundles";

const OUTPUT_DIRECTORY = "dist/workers";

buildWorkers({ outDir: OUTPUT_DIRECTORY }).catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
