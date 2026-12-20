import { drizzle } from "drizzle-orm/node-postgres";
import { boardAdapters } from "../lib/ats/board-adapters";
import { BOARD_FRESHNESS_HOURS } from "../lib/config/parse-config";
import { refreshStaleBoards } from "../lib/jobs/refresh-board";
import { relations } from "../db/schema";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const database = drizzle(databaseUrl, { relations });
  try {
    const results = await refreshStaleBoards(database, boardAdapters, {
      now: new Date(),
      freshnessHours: BOARD_FRESHNESS_HOURS,
    });
    const counts: Record<string, number> = {};
    for (const result of results.values()) {
      counts[result] = (counts[result] ?? 0) + 1;
    }
    console.log(JSON.stringify({ boardsClaimed: results.size, ...counts }));
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
