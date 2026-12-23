import { readFile } from "node:fs/promises";
import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "../db/schema";
import {
  createBedrockEmbedder,
  type Embedder,
} from "../lib/embeddings/bedrock-embedder";
import { evaluateRanking } from "../lib/evaluation/evaluate-ranking";
import { createHashingEmbedder } from "../lib/evaluation/hashing-embedder";
import { labelledSearchSetSchema } from "../lib/evaluation/labelled-search-schema";
import {
  parseEvaluationArgs,
  type EmbedderChoice,
} from "../lib/evaluation/parse-evaluation-args";

function createEmbedder(choice: EmbedderChoice): Embedder {
  return choice === "bedrock"
    ? createBedrockEmbedder()
    : createHashingEmbedder();
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }
  const { labelsPath, embedder } = parseEvaluationArgs(process.argv.slice(2));
  const { searches } = labelledSearchSetSchema.parse(
    JSON.parse(await readFile(labelsPath, "utf8")),
  );

  const database = drizzle(databaseUrl, { relations });
  try {
    const report = await evaluateRanking({
      db: database,
      embedder: createEmbedder(embedder),
      searches,
    });
    console.log(JSON.stringify(report, null, 2));
    if (!report.passes) process.exitCode = 1;
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
