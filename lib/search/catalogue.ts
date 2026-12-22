import type { relations } from "@/db/schema";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import { searchAndRankJobs } from "./search-jobs";

type Database = NodePgDatabase<typeof relations>;

export type BoardCheck = { lastSuccessfulFetchAt: Date | null };

export type CoverageOptions = {
  now: Date;
  freshnessHours: number;
};

export class SearchDatabaseUnavailableError extends Error {}

const HOUR_MS = 60 * 60 * 1000;

export async function readCatalogue(db: Database, criteria: SearchCriteria) {
  try {
    return await db.transaction(
      async (tx) => {
        const boards = await tx.query.employerBoards.findMany({
          columns: { lastSuccessfulFetchAt: true },
          where: { active: true },
        });
        const ranked = await searchAndRankJobs(criteria, tx);
        return { boards, ranked };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  } catch (cause) {
    throw new SearchDatabaseUnavailableError(
      "Search database operation failed",
      {
        cause,
      },
    );
  }
}

export function summariseCoverage(
  boards: readonly BoardCheck[],
  { now, freshnessHours }: CoverageOptions,
) {
  const staleBefore = now.getTime() - freshnessHours * HOUR_MS;
  const checks = boards.flatMap(({ lastSuccessfulFetchAt }) =>
    lastSuccessfulFetchAt ? [lastSuccessfulFetchAt.getTime()] : [],
  );

  return {
    boardsChecked: boards.length,
    partialCoverage:
      checks.length < boards.length ||
      checks.some((check) => check <= staleBefore),
    oldestCheckAt: checks.length ? new Date(Math.min(...checks)) : null,
  };
}
