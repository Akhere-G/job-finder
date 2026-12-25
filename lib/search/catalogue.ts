import type { Database, Transaction } from "@/db/types";
import type { SearchCriteria } from "./criteria";
import { activeRulesScoring, type RulesScoring } from "./score-job";
import { searchAndRankJobs } from "./search-jobs";

export type BoardCheck = {
  employerId: string;
  lastSuccessfulFetchAt: Date | null;
};

export type CoverageOptions = {
  now: Date;
  freshnessHours: number;
};

export class SearchDatabaseUnavailableError extends Error {}

const HOUR_MS = 60 * 60 * 1000;

export function readActiveBoards(
  tx: Database | Transaction,
): Promise<BoardCheck[]> {
  return tx.query.employerBoards.findMany({
    columns: { employerId: true, lastSuccessfulFetchAt: true },
    where: { active: true },
  });
}

export async function readCatalogueSnapshot<Result>(
  db: Database,
  read: (tx: Transaction) => Promise<Result>,
): Promise<Result> {
  try {
    return await db.transaction(read, {
      isolationLevel: "repeatable read",
      accessMode: "read only",
    });
  } catch (cause) {
    throw new SearchDatabaseUnavailableError(
      "Search database operation failed",
      { cause },
    );
  }
}

export function readCatalogueWith<Jobs>(
  db: Database,
  readJobs: (tx: Transaction) => Promise<Jobs>,
) {
  return readCatalogueSnapshot(db, async (tx) => {
    const boards = await readActiveBoards(tx);
    const jobs = await readJobs(tx);
    return { boards, jobs };
  });
}

export async function readCatalogue(
  db: Database,
  criteria: SearchCriteria,
  scoring: RulesScoring = activeRulesScoring(),
) {
  const { boards, jobs } = await readCatalogueWith(db, (tx) =>
    searchAndRankJobs(criteria, tx, scoring),
  );
  return { boards, ranked: jobs };
}

function successfulChecks(boards: readonly BoardCheck[]) {
  return boards.flatMap(({ lastSuccessfulFetchAt }) =>
    lastSuccessfulFetchAt ? [lastSuccessfulFetchAt.getTime()] : [],
  );
}

export function summariseCatalogue(boards: readonly BoardCheck[]) {
  const checks = successfulChecks(boards);
  const employerIds = new Set(boards.map(({ employerId }) => employerId));
  return {
    employerCount: employerIds.size,
    oldestCheckAt: checks.length ? new Date(Math.min(...checks)) : null,
  };
}

export function summariseCoverage(
  boards: readonly BoardCheck[],
  { now, freshnessHours }: CoverageOptions,
) {
  const staleBefore = now.getTime() - freshnessHours * HOUR_MS;
  const checks = successfulChecks(boards);

  return {
    boardsChecked: boards.length,
    ...summariseCatalogue(boards),
    partialCoverage:
      checks.length < boards.length ||
      checks.some((check) => check <= staleBefore),
  };
}
