import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "../db/schema";
import {
  deleteNonTechJobs,
  NON_TECH_CLEANUP_BATCH_SIZE,
} from "../lib/jobs/delete-non-tech-jobs";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }
  const { values } = parseArgs({
    options: { "dry-run": { type: "boolean", default: false } },
  });

  const database = drizzle(databaseUrl, { relations });
  try {
    const result = await deleteNonTechJobs(database, {
      now: new Date(),
      batchSize: NON_TECH_CLEANUP_BATCH_SIZE,
      dryRun: values["dry-run"],
    });
    console.log(JSON.stringify(result));
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
