import { and, eq, lt, or } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { ZodError } from "zod";
import {
  jobMatches,
  savedSearches,
  searchRuns,
  type relations,
} from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import {
  BOARD_FRESHNESS_HOURS,
  SEARCH_DEADLINE_SECONDS,
} from "@/lib/config/parse-config";
import { toSearchCriteria } from "@/lib/domain/to-search-criteria";
import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import { EmbeddingProviderError } from "@/lib/embeddings/embedding-provider-error";
import { ensureQueryEmbeddings } from "@/lib/embeddings/ensure-query-embeddings";
import {
  refreshStaleBoards,
  type BoardAdapters,
} from "@/lib/jobs/refresh-board";
import {
  SearchDatabaseUnavailableError,
  summariseCoverage,
} from "@/lib/search/catalogue";
import type { SearchCriteria } from "@/lib/search/criteria";
import {
  rankByHybrid,
  rankByRules,
  type RankedCatalogue,
} from "./rank-catalogue";
import { readQueryEmbeddings } from "./read-query-embeddings";

type Database = NodePgDatabase<typeof relations>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type ExecuteSearchRunDeps = {
  db: Database;
  adapters: BoardAdapters;
  now: () => Date;
  freshnessHours?: number;
  leaseMs?: number;
  deadlineMs?: number;
  refreshBoards?: boolean;
  embedder?: Embedder;
};

export type ExecuteSearchRunResult = {
  searchRunId: string;
  status: RunStatus;
};

type ClaimedRun = SearchRun & { leaseExpiresAt: Date };
type RunStatus = SearchRun["status"];
type MatchingResult = Omit<RankedCatalogue, "boards"> & {
  partialCoverage: boolean;
};

const DEFAULT_LEASE_MS = 60 * 1000;
const DEFAULT_DEADLINE_MS = SEARCH_DEADLINE_SECONDS * 1000;

const UNKNOWN_EMBEDDING_FAILURE = "unknown";

const ERROR_CODES = {
  invalidCriteria: "invalid_criteria",
  databaseUnavailable: "database_unavailable",
  matchingFailed: "matching_failed",
} as const;

export class SearchRunNotFoundError extends Error {}

function logEvent(
  event: string,
  searchRunId: string,
  details: Record<string, string> = {},
): void {
  console.error(JSON.stringify({ event, searchRunId, ...details }));
}

function errorCodeFor(error: unknown): string {
  if (error instanceof ZodError) return ERROR_CODES.invalidCriteria;
  if (error instanceof SearchDatabaseUnavailableError) {
    return ERROR_CODES.databaseUnavailable;
  }
  return ERROR_CODES.matchingFailed;
}

function ownedRun(run: ClaimedRun) {
  return and(
    eq(searchRuns.id, run.id),
    eq(searchRuns.status, "running"),
    eq(searchRuns.leaseExpiresAt, run.leaseExpiresAt),
  );
}

async function claimRun(
  db: Database,
  searchRunId: string,
  now: Date,
  leaseMs: number,
): Promise<ClaimedRun | undefined> {
  const [claimed] = await db
    .update(searchRuns)
    .set({
      status: "running",
      leaseExpiresAt: new Date(now.getTime() + leaseMs),
      startedAt: now,
    })
    .where(
      and(
        eq(searchRuns.id, searchRunId),
        or(
          eq(searchRuns.status, "pending"),
          and(
            eq(searchRuns.status, "running"),
            lt(searchRuns.leaseExpiresAt, now),
          ),
        ),
      ),
    )
    .returning();
  if (!claimed?.leaseExpiresAt) return;
  return { ...claimed, leaseExpiresAt: claimed.leaseExpiresAt };
}

async function readStatus(
  db: Database | Transaction,
  searchRunId: string,
): Promise<RunStatus> {
  const [run] = await db
    .select({ status: searchRuns.status })
    .from(searchRuns)
    .where(eq(searchRuns.id, searchRunId));
  if (!run) throw new SearchRunNotFoundError("Search run not found");
  return run.status;
}

async function refreshWithinDeadline(
  refresh: Promise<unknown>,
  deadlineMs: number,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, deadlineMs);
  });
  try {
    await Promise.race([refresh, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

async function embedQueries(
  run: ClaimedRun,
  { db, embedder, now }: ExecuteSearchRunDeps,
): Promise<void> {
  if (!embedder) return;
  try {
    await ensureQueryEmbeddings({ db, embedder, now: now() }, run);
  } catch (error) {
    logEvent("embedding_failed", run.id, {
      code:
        error instanceof EmbeddingProviderError
          ? error.code
          : UNKNOWN_EMBEDDING_FAILURE,
    });
  }
}

async function rankCatalogue(
  run: ClaimedRun,
  { db, embedder }: ExecuteSearchRunDeps,
  criteria: SearchCriteria,
): Promise<RankedCatalogue> {
  const queryEmbeddings = embedder
    ? await readQueryEmbeddings(db, run.savedSearchId)
    : undefined;
  if (!queryEmbeddings) return rankByRules(db, criteria);
  return rankByHybrid(db, criteria, queryEmbeddings);
}

async function refreshBoardsWithinDeadline(
  runId: string,
  deps: ExecuteSearchRunDeps,
): Promise<void> {
  const {
    db,
    adapters,
    now,
    freshnessHours = BOARD_FRESHNESS_HOURS,
    deadlineMs = DEFAULT_DEADLINE_MS,
  } = deps;
  let refreshStopped = false;
  try {
    await refreshWithinDeadline(
      refreshStaleBoards(db, adapters, {
        now: now(),
        freshnessHours,
        shouldStop: () => refreshStopped,
      }).catch(() => logEvent("refresh_failed", runId)),
      deadlineMs,
    );
  } finally {
    refreshStopped = true;
  }
}

async function findMatches(
  run: ClaimedRun,
  deps: ExecuteSearchRunDeps,
): Promise<MatchingResult> {
  const {
    now,
    freshnessHours = BOARD_FRESHNESS_HOURS,
    refreshBoards = true,
  } = deps;
  const criteria = toSearchCriteria(run.criteriaSnapshot);

  if (refreshBoards) await refreshBoardsWithinDeadline(run.id, deps);

  await embedQueries(run, deps);

  const { boards, ...ranking } = await rankCatalogue(run, deps, criteria);
  const { partialCoverage } = summariseCoverage(boards, {
    now: now(),
    freshnessHours,
  });
  return { ...ranking, partialCoverage };
}

async function moveLatestPointer(
  tx: Transaction,
  savedSearch: { id: string; latestSearchRunId: string | null },
  run: ClaimedRun,
): Promise<void> {
  if (savedSearch.latestSearchRunId) {
    const [latest] = await tx
      .select({ requestedAt: searchRuns.requestedAt })
      .from(searchRuns)
      .where(eq(searchRuns.id, savedSearch.latestSearchRunId));
    if (latest && latest.requestedAt >= run.requestedAt) return;
  }
  await tx
    .update(savedSearches)
    .set({ latestSearchRunId: run.id })
    .where(eq(savedSearches.id, savedSearch.id));
}

async function insertMatches(
  tx: Transaction,
  run: ClaimedRun,
  matches: MatchingResult["matches"],
  now: Date,
): Promise<void> {
  if (matches.length === 0) return;
  await tx.insert(jobMatches).values(
    matches.map((match) => ({
      searchRunId: run.id,
      jobId: match.job.id,
      rank: match.rank,
      finalScore: match.score,
      reasons: match.reasons,
      missingInformation: match.missingInformation,
      scoreBreakdown: match.scoreBreakdown,
      createdAt: now,
    })),
  );
}

async function finishRun(
  db: Database,
  run: ClaimedRun,
  result: MatchingResult,
  now: Date,
): Promise<RunStatus> {
  return db.transaction(async (tx) => {
    const [savedSearch] = await tx
      .select({
        id: savedSearches.id,
        status: savedSearches.status,
        criteriaVersion: savedSearches.criteriaVersion,
        latestSearchRunId: savedSearches.latestSearchRunId,
      })
      .from(savedSearches)
      .where(eq(savedSearches.id, run.savedSearchId))
      .for("update");

    const stillCurrent =
      savedSearch?.status === "active" &&
      savedSearch.criteriaVersion === run.criteriaVersion;
    const status = stillCurrent ? "complete" : "superseded";
    const [updated] = await tx
      .update(searchRuns)
      .set({
        status,
        leaseExpiresAt: null,
        completedAt: now,
        ...(stillCurrent && {
          scoringMethod: result.scoringMethod,
          scoringVersion: result.scoringVersion,
          candidateCount: result.candidateCount,
          resultCount: result.matches.length,
          partialCoverage: result.partialCoverage,
        }),
      })
      .where(ownedRun(run))
      .returning({ id: searchRuns.id });
    if (!updated) return readStatus(tx, run.id);
    if (!stillCurrent) return status;

    await insertMatches(tx, run, result.matches, now);
    await moveLatestPointer(tx, savedSearch, run);
    return status;
  });
}

async function failRun(
  db: Database,
  run: ClaimedRun,
  errorCode: string,
  now: Date,
): Promise<void> {
  await db
    .update(searchRuns)
    .set({
      status: "failed",
      errorCode,
      leaseExpiresAt: null,
      completedAt: now,
    })
    .where(ownedRun(run));
}

export async function executeSearchRun(
  deps: ExecuteSearchRunDeps,
  searchRunId: string,
): Promise<ExecuteSearchRunResult> {
  const { db, now, leaseMs = DEFAULT_LEASE_MS } = deps;
  const run = await claimRun(db, searchRunId, now(), leaseMs);
  if (!run) return { searchRunId, status: await readStatus(db, searchRunId) };

  try {
    const result = await findMatches(run, deps);
    return { searchRunId, status: await finishRun(db, run, result, now()) };
  } catch (error) {
    const errorCode = errorCodeFor(error);
    logEvent("search_run_failed", searchRunId, { errorCode });
    await failRun(db, run, errorCode, now());
    return { searchRunId, status: "failed" };
  }
}
