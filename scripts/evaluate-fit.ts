import { evaluateFit } from "../lib/evaluation/fit-evaluation";
import { buildFitEvaluationSet } from "../lib/evaluation/fit-evaluation-set";
import { createHashingEmbedder } from "../lib/evaluation/hashing-embedder";

const EVALUATION_DATE = new Date("2026-12-25T09:00:00Z");
const PROFILE_SIMILARITY_WEIGHTS = [0, 0.05, 0.1, 0.15, 0.2, 0.3];

async function main() {
  const report = await evaluateFit({
    set: buildFitEvaluationSet(EVALUATION_DATE),
    embedder: createHashingEmbedder(),
    now: EVALUATION_DATE,
    profileSimilarityWeights: PROFILE_SIMILARITY_WEIGHTS,
  });
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Evaluation failed");
  process.exitCode = 1;
});
