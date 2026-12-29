import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "../db/schema";
import {
  CLASSIFY_EMPLOYMENT_BATCH_SIZE,
  classifyEmploymentTypes,
} from "../lib/jobs/classify-employment-types";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const database = drizzle(databaseUrl, { relations });
  try {
    const result = await classifyEmploymentTypes(database, {
      batchSize: CLASSIFY_EMPLOYMENT_BATCH_SIZE,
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
