import type { Database, Transaction } from "@/db/types";
import type { SearchCriteria } from "./criteria";
import { searchAndRankJobs } from "./search-jobs";

export type BoardCheck = { lastSuccessfulFetchAt: Date | null };

export type CoverageOptions = {
  now: Date;
  freshnessHours: number;
};

export class SearchDatabaseUnavailableError extends Error {}

const HOUR_MS = 60 * 60 * 1000;

export async function readCatalogueWith<Jobs>(
  db: Database,
  readJobs: (tx: Transaction) => Promise<Jobs>,
) {
  try {
    return await db.transaction(
      async (tx) => {
        const boards = await tx.query.employerBoards.findMany({
          columns: { lastSuccessfulFetchAt: true },
          where: { active: true },
        });
        const jobs = await readJobs(tx);
        return { boards, jobs };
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

export async function readCatalogue(db: Database, criteria: SearchCriteria) {
  const { boards, jobs } = await readCatalogueWith(db, (tx) =>
    searchAndRankJobs(criteria, tx),
  );
  return { boards, ranked: jobs };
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
