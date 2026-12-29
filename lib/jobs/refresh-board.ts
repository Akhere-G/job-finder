import { and, eq, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { employerBoards, jobs, type relations } from "@/db/schema";
import { RETIRED_BOARD_REASON, type EmployerBoard } from "@/db/employer-schema";
import type { BoardAdapters } from "@/lib/ats/job-api";
import type { NormalisedJob } from "@/lib/ats/job-schema";
import { classifyLocation } from "@/lib/domain/classify-location";
import { classifyEmploymentType } from "@/lib/domain/employment-type";
import { classifySeniority } from "@/lib/domain/classify-seniority";
import { toJobLocationKeys } from "@/lib/domain/distance";
import { isTechJobTitle } from "@/lib/domain/tech-job-title";
import {
  buildJobEmbeddingText,
  hashEmbeddingText,
} from "@/lib/embeddings/embedding-text";
import { computeContentHash } from "./content-hash";
import { deleteUnreferencedJobs } from "./delete-unreferenced-jobs";
import { syncJobInsights, type JobDescription } from "./sync-job-insights";

type Database = NodePgDatabase<typeof relations>;

export type { BoardAdapters } from "@/lib/ats/job-api";

export type RefreshOptions = {
  now: Date;
  freshnessHours: number;
  shouldStop?: () => boolean;
};

export type RefreshResult = "refreshed" | "failed" | "lease_lost";

export type RefreshOutcome = {
  result: RefreshResult;
  jobsUpserted: number;
  jobsClosed: number;
  jobsFiltered: number;
  jobsDeleted: number;
};

const HOUR_MS = 60 * 60 * 1000;
const FETCH_LEASE_MS = 2 * 60 * 1000;
const MAX_CONSECUTIVE_FAILURES = 5;
const JOB_INSERT_BATCH_SIZE = 200;
const MAX_ERROR_LENGTH = 500;
const INCOMPLETE_SNAPSHOT_ERROR = "Incomplete snapshot";
const DISABLED_REASON = "Too many consecutive fetch failures";
const UNKNOWN_ERROR = "Unknown error";

function leaseClaim(now: Date) {
  return {
    fetchLeaseToken: sql`gen_random_uuid()`,
    fetchLeaseExpiresAt: new Date(now.getTime() + FETCH_LEASE_MS),
    lastAttemptAt: now,
  };
}

function leaseIsFree(now: Date) {
  return or(
    isNull(employerBoards.fetchLeaseExpiresAt),
    lte(employerBoards.fetchLeaseExpiresAt, now),
  );
}

function notFetchedOnLondonDate(runDate: string) {
  return or(
    isNull(employerBoards.lastSuccessfulFetchAt),
    sql`(${employerBoards.lastSuccessfulFetchAt} AT TIME ZONE 'Europe/London')::date <> ${runDate}::date`,
  );
}

export async function claimStaleBoards(
  db: Database,
  { now, freshnessHours }: RefreshOptions,
): Promise<EmployerBoard[]> {
  const staleBefore = new Date(now.getTime() - freshnessHours * HOUR_MS);
  return db
    .update(employerBoards)
    .set(leaseClaim(now))
    .where(
      and(
        eq(employerBoards.active, true),
        or(
          isNull(employerBoards.lastSuccessfulFetchAt),
          lte(employerBoards.lastSuccessfulFetchAt, staleBefore),
        ),
        leaseIsFree(now),
      ),
    )
    .returning();
}

export async function claimBoardById(
  db: Database,
  boardId: string,
  now: Date,
  runDate: string,
): Promise<EmployerBoard | null> {
  const [board] = await db
    .update(employerBoards)
    .set(leaseClaim(now))
    .where(
      and(
        eq(employerBoards.id, boardId),
        eq(employerBoards.active, true),
        notFetchedOnLondonDate(runDate),
        leaseIsFree(now),
      ),
    )
    .returning();
  return board ?? null;
}

function toErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : UNKNOWN_ERROR;
  return message.slice(0, MAX_ERROR_LENGTH);
}

function holdsLease(board: EmployerBoard) {
  return board.fetchLeaseToken
    ? and(
        eq(employerBoards.id, board.id),
        eq(employerBoards.fetchLeaseToken, board.fetchLeaseToken),
      )
    : sql`false`;
}

function withoutJobChanges(result: RefreshResult): RefreshOutcome {
  return {
    result,
    jobsUpserted: 0,
    jobsClosed: 0,
    jobsFiltered: 0,
    jobsDeleted: 0,
  };
}

async function recordFailure(
  db: Database,
  board: EmployerBoard,
  message: string,
): Promise<RefreshOutcome> {
  const failures = sql`${employerBoards.consecutiveFailures} + 1`;
  const reachedLimit = sql`${failures} >= ${MAX_CONSECUTIVE_FAILURES}`;
  const released = await db
    .update(employerBoards)
    .set({
      lastFetchStatus: "error",
      lastFetchError: message,
      consecutiveFailures: failures,
      active: sql`${employerBoards.active} AND NOT (${reachedLimit})`,
      disabledReason: sql`CASE WHEN ${reachedLimit} THEN ${DISABLED_REASON} ELSE ${employerBoards.disabledReason} END`,
      fetchLeaseToken: null,
      fetchLeaseExpiresAt: null,
    })
    .where(holdsLease(board))
    .returning({ id: employerBoards.id });
  return withoutJobChanges(released.length > 0 ? "failed" : "lease_lost");
}

function toJobRow(
  job: NormalisedJob,
  boardId: string,
  now: Date,
): typeof jobs.$inferInsert {
  const { locationHints, ...storedJob } = job;
  const location = classifyLocation(job.locationText ?? "", locationHints);
  return {
    ...storedJob,
    boardId,
    seniority: classifySeniority(job.title),
    employmentType: classifyEmploymentType(job),
    locationScope: location.scope,
    locationPlaces: location.places,
    jobLocationKeys: toJobLocationKeys(location, job.locationText ?? ""),
    firstSeenAt: now,
    lastSeenAt: now,
    closedAt: null,
    contentHash: computeContentHash(job),
    embeddingInputHash: hashEmbeddingText(buildJobEmbeddingText(job)),
    contentChangedAt: now,
  };
}

function dedupeByExternalId(snapshotJobs: NormalisedJob[]): NormalisedJob[] {
  const byExternalId = new Map<string, NormalisedJob>();
  for (const job of snapshotJobs) {
    byExternalId.set(job.externalId, job);
  }
  return [...byExternalId.values()];
}

function excluded(column: string) {
  return sql.raw(`excluded."${column}"`);
}

async function upsertJobs(
  tx: Database,
  board: EmployerBoard,
  rows: (typeof jobs.$inferInsert)[],
  now: Date,
): Promise<JobDescription[]> {
  const retiredBoard = tx
    .select({ id: employerBoards.id })
    .from(employerBoards)
    .where(
      and(
        eq(employerBoards.id, jobs.boardId),
        eq(employerBoards.employerId, board.employerId),
        eq(employerBoards.active, false),
        eq(employerBoards.disabledReason, RETIRED_BOARD_REASON),
      ),
    );

  const upserted: JobDescription[] = [];
  for (let start = 0; start < rows.length; start += JOB_INSERT_BATCH_SIZE) {
    const batch = rows.slice(start, start + JOB_INSERT_BATCH_SIZE);
    const stored = await tx
      .insert(jobs)
      .values(batch)
      .onConflictDoUpdate({
        target: [jobs.externalSource, jobs.externalId],
        set: {
          boardId: sql`CASE WHEN EXISTS (${retiredBoard}) THEN ${excluded("board_id")} ELSE ${jobs.boardId} END`,
          title: sql`${excluded("title")}`,
          seniority: sql`${excluded("seniority")}`,
          employmentType: sql`${excluded("employment_type")}`,
          locationText: sql`${excluded("location_text")}`,
          locationScope: sql`${excluded("location_scope")}`,
          locationPlaces: sql`${excluded("location_places")}`,
          jobLocationKeys: sql`${excluded("job_location_keys")}`,
          workMode: sql`${excluded("work_mode")}`,
          salaryMin: sql`${excluded("salary_min")}`,
          salaryMax: sql`${excluded("salary_max")}`,
          salaryCurrency: sql`${excluded("salary_currency")}`,
          salaryPeriod: sql`${excluded("salary_period")}`,
          description: sql`CASE WHEN ${jobs.contentHash} <> ${excluded("content_hash")} THEN ${excluded("description")} ELSE ${jobs.description} END`,
          applyUrl: sql`${excluded("apply_url")}`,
          postedAt: sql`${excluded("posted_at")}`,
          lastSeenAt: now,
          contentChangedAt: sql`CASE WHEN ${jobs.contentHash} <> ${excluded("content_hash")} OR ${jobs.closedAt} IS NOT NULL THEN ${now.toISOString()}::timestamptz ELSE ${jobs.contentChangedAt} END`,
          contentHash: sql`${excluded("content_hash")}`,
          embeddingInputHash: sql`${excluded("embedding_input_hash")}`,
          closedAt: null,
          updatedAt: now,
        },
      })
      .returning({ jobId: jobs.id, description: jobs.description });
    upserted.push(...stored);
  }
  return upserted;
}

type ClosedJob = { id: string; title: string };

function splitByTechTitle(snapshotJobs: NormalisedJob[]) {
  const techJobs: NormalisedJob[] = [];
  let filtered = 0;
  for (const job of dedupeByExternalId(snapshotJobs)) {
    if (isTechJobTitle(job.title)) techJobs.push(job);
    else filtered += 1;
  }
  return { techJobs, filtered };
}

async function closeUnseenJobs(
  tx: Database,
  boardId: string,
  now: Date,
): Promise<ClosedJob[]> {
  return tx
    .update(jobs)
    .set({ closedAt: now })
    .where(
      and(
        eq(jobs.boardId, boardId),
        isNull(jobs.closedAt),
        lt(jobs.lastSeenAt, now),
      ),
    )
    .returning({ id: jobs.id, title: jobs.title });
}

function nonTechIds(closed: ClosedJob[]): string[] {
  const ids: string[] = [];
  for (const job of closed) {
    if (!isTechJobTitle(job.title)) ids.push(job.id);
  }
  return ids;
}

async function commitSnapshot(
  db: Database,
  board: EmployerBoard,
  snapshotJobs: NormalisedJob[],
  now: Date,
): Promise<RefreshOutcome> {
  return db.transaction(async (tx) => {
    const released = await tx
      .update(employerBoards)
      .set({
        lastSuccessfulFetchAt: now,
        lastFetchStatus: "ok",
        lastFetchError: null,
        consecutiveFailures: 0,
        fetchLeaseToken: null,
        fetchLeaseExpiresAt: null,
      })
      .where(holdsLease(board))
      .returning({ id: employerBoards.id });
    if (released.length === 0) return withoutJobChanges("lease_lost");

    const { techJobs, filtered } = splitByTechTitle(snapshotJobs);
    const rows = techJobs.map((job) => toJobRow(job, board.id, now));
    const upserted = await upsertJobs(tx, board, rows, now);
    await syncJobInsights(tx, upserted, now);
    const closed = await closeUnseenJobs(tx, board.id, now);
    const deleted = await deleteUnreferencedJobs(tx, nonTechIds(closed));
    return {
      result: "refreshed",
      jobsUpserted: rows.length,
      jobsClosed: closed.length - deleted.length,
      jobsFiltered: filtered,
      jobsDeleted: deleted.length,
    };
  });
}

export async function refreshBoardWithCounts(
  db: Database,
  adapters: BoardAdapters,
  board: EmployerBoard,
  now: Date,
): Promise<RefreshOutcome> {
  try {
    const snapshot = await adapters[board.provider].fetchBoard(board);
    if (!snapshot.complete) {
      return await recordFailure(db, board, INCOMPLETE_SNAPSHOT_ERROR);
    }
    return await commitSnapshot(db, board, snapshot.jobs, now);
  } catch (error) {
    return recordFailure(db, board, toErrorMessage(error));
  }
}

export async function refreshBoard(
  db: Database,
  adapters: BoardAdapters,
  board: EmployerBoard,
  now: Date,
): Promise<RefreshResult> {
  const { result } = await refreshBoardWithCounts(db, adapters, board, now);
  return result;
}

export async function refreshStaleBoards(
  db: Database,
  adapters: BoardAdapters,
  options: RefreshOptions,
): Promise<Map<string, RefreshOutcome>> {
  const { shouldStop = () => false } = options;
  const outcomes = new Map<string, RefreshOutcome>();
  const claimed = await claimStaleBoards(db, options);
  for (const board of claimed) {
    if (shouldStop()) break;
    outcomes.set(
      board.id,
      await refreshBoardWithCounts(db, adapters, board, options.now),
    );
  }
  return outcomes;
}
