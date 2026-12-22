import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "../db/schema";
import { collectBetaMetrics } from "../lib/metrics/beta-metrics";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const database = drizzle(databaseUrl, { relations });
  try {
    const metrics = await collectBetaMetrics(database, new Date());
    console.log(JSON.stringify(metrics, null, 2));
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
