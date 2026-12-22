import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "../db/schema";
import { pruneActivityDays } from "../lib/metrics/prune-activity-days";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const database = drizzle(databaseUrl, { relations });
  try {
    const deleted = await pruneActivityDays(database, new Date());
    console.log(JSON.stringify({ activityDaysDeleted: deleted }));
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
