import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import { boardAdapters } from "../lib/ats/board-adapters";
import { BOARD_FRESHNESS_HOURS } from "../lib/config/parse-config";
import { londonDate } from "../lib/domain/london-date";
import { refreshStaleBoards } from "../lib/jobs/refresh-board";
import { ingestBoard } from "../lib/workflow/ingest-board";
import { relations } from "../db/schema";

type Database = ReturnType<typeof drizzle<typeof relations>>;

async function refreshOneBoard(database: Database, boardId: string) {
  const now = new Date();
  const result = await ingestBoard(
    { db: database, adapters: boardAdapters, now: () => now },
    { boardId, runDate: londonDate(now) },
  );
  console.log(JSON.stringify(result));
}

async function refreshEveryStaleBoard(database: Database) {
  const results = await refreshStaleBoards(database, boardAdapters, {
    now: new Date(),
    freshnessHours: BOARD_FRESHNESS_HOURS,
  });
  const counts: Record<string, number> = {};
  const totals = {
    jobsUpserted: 0,
    jobsClosed: 0,
    jobsFiltered: 0,
    jobsDeleted: 0,
  };
  for (const outcome of results.values()) {
    counts[outcome.result] = (counts[outcome.result] ?? 0) + 1;
    totals.jobsUpserted += outcome.jobsUpserted;
    totals.jobsClosed += outcome.jobsClosed;
    totals.jobsFiltered += outcome.jobsFiltered;
    totals.jobsDeleted += outcome.jobsDeleted;
  }
  console.log(
    JSON.stringify({ boardsClaimed: results.size, ...counts, ...totals }),
  );
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }
  const { values } = parseArgs({ options: { board: { type: "string" } } });

  const database = drizzle(databaseUrl, { relations });
  try {
    if (values.board) {
      await refreshOneBoard(database, values.board);
    } else {
      await refreshEveryStaleBoard(database);
    }
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
