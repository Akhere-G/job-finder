import { drizzle } from "drizzle-orm/node-postgres";
import { parseArgs } from "node:util";
import { relations } from "../db/schema";
import { createBedrockInsightClient } from "../lib/insights/bedrock-insight-client";
import {
  countModelExtractionsToday,
  countPendingInsights,
  extractJobInsightsStage,
} from "../lib/workflow/extract-job-insights";

const DEFAULT_LIMIT = 500;
const TIME_BUDGET_MS = 60 * 60 * 1000;

function readOptions() {
  const { values } = parseArgs({
    options: {
      limit: { type: "string", default: String(DEFAULT_LIMIT) },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error("--limit must be a whole number of at least 1.");
  }
  return { limit, dryRun: values["dry-run"] };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }
  const { limit, dryRun } = readOptions();

  const database = drizzle(databaseUrl, { relations });
  try {
    const pending = await countPendingInsights(database);
    if (dryRun) {
      console.log(JSON.stringify({ pending }));
      return;
    }
    const now = () => new Date();
    const extractedToday = await countModelExtractionsToday(database, now());
    const result = await extractJobInsightsStage(
      {
        db: database,
        now,
        model: createBedrockInsightClient(),
        dailyLimit: extractedToday + limit,
        timeBudgetMs: TIME_BUDGET_MS,
      },
      {},
    );
    console.log(JSON.stringify({ pending, ...result }));
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
