import { and, eq, inArray } from "drizzle-orm";
import {
  applications,
  employerBoards,
  jobMatches,
  jobs,
  notificationJobs,
  notifications,
  savedSearches,
  searchRuns,
  users,
} from "@/db/schema";
import type { Database, Transaction } from "@/db/types";
import {
  planDigest,
  type DigestApplication,
  type DigestCandidate,
  type DigestPlan,
} from "@/lib/domain/digest-selection";

type Reader = Database | Transaction;

export type DigestRunContext = DigestCandidate & {
  userId: string;
  savedSearchId: string;
};

async function readRunContext(db: Reader, searchRunId: string) {
  const [row] = await db
    .select({
      trigger: searchRuns.trigger,
      status: searchRuns.status,
      runDate: searchRuns.runDate,
      savedSearchId: savedSearches.id,
      savedSearchStatus: savedSearches.status,
      alertsEnabled: savedSearches.alertsEnabled,
      latestSearchRunId: savedSearches.latestSearchRunId,
      userId: users.id,
      emailDigestsEnabled: users.emailDigestsEnabled,
      emailVerified: users.emailVerified,
    })
    .from(searchRuns)
    .innerJoin(savedSearches, eq(savedSearches.id, searchRuns.savedSearchId))
    .innerJoin(users, eq(users.id, savedSearches.userId))
    .where(eq(searchRuns.id, searchRunId));
  return row;
}

async function readMatches(db: Reader, searchRunId: string) {
  return db
    .select({
      jobId: jobMatches.jobId,
      rank: jobMatches.rank,
      closedAt: jobs.closedAt,
      boardLastSuccessfulFetchAt: employerBoards.lastSuccessfulFetchAt,
    })
    .from(jobMatches)
    .innerJoin(jobs, eq(jobs.id, jobMatches.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .where(eq(jobMatches.searchRunId, searchRunId));
}

async function readApplications(
  db: Reader,
  userId: string,
  jobIds: string[],
): Promise<Map<string, DigestApplication>> {
  const found = new Map<string, DigestApplication>();
  if (jobIds.length === 0) return found;
  const rows = await db
    .select({
      jobId: applications.jobId,
      status: applications.status,
      reviewState: applications.reviewState,
    })
    .from(applications)
    .where(
      and(eq(applications.userId, userId), inArray(applications.jobId, jobIds)),
    );
  for (const { jobId, status, reviewState } of rows) {
    found.set(jobId, { status, reviewState });
  }
  return found;
}

async function readNotifiedJobIds(
  db: Reader,
  savedSearchId: string,
): Promise<Set<string>> {
  const rows = await db
    .select({ jobId: notificationJobs.jobId })
    .from(notificationJobs)
    .innerJoin(
      notifications,
      eq(notifications.id, notificationJobs.notificationId),
    )
    .where(eq(notifications.savedSearchId, savedSearchId));
  const jobIds = new Set<string>();
  for (const { jobId } of rows) jobIds.add(jobId);
  return jobIds;
}

export async function loadDigestRunContext(
  db: Reader,
  searchRunId: string,
): Promise<DigestRunContext | null> {
  const context = await readRunContext(db, searchRunId);
  if (!context) return null;

  const matchRows = await readMatches(db, searchRunId);
  const jobIds: string[] = [];
  for (const row of matchRows) jobIds.push(row.jobId);
  const ownApplications = await readApplications(db, context.userId, jobIds);
  const notifiedJobIds = await readNotifiedJobIds(db, context.savedSearchId);

  const matches: DigestRunContext["matches"] = [];
  for (const row of matchRows) {
    matches.push({
      jobId: row.jobId,
      rank: row.rank,
      closed: row.closedAt !== null,
      boardLastSuccessfulFetchAt: row.boardLastSuccessfulFetchAt,
      application: ownApplications.get(row.jobId) ?? null,
      previouslyNotified: notifiedJobIds.has(row.jobId),
    });
  }

  return {
    searchRunId,
    userId: context.userId,
    savedSearchId: context.savedSearchId,
    run: {
      trigger: context.trigger,
      status: context.status,
      runDate: context.runDate,
    },
    savedSearch: {
      status: context.savedSearchStatus,
      alertsEnabled: context.alertsEnabled,
      latestSearchRunId: context.latestSearchRunId,
    },
    user: {
      emailDigestsEnabled: context.emailDigestsEnabled,
      emailVerified: context.emailVerified,
    },
    matches,
  };
}

export async function planDigestForRun(
  db: Reader,
  searchRunId: string,
  now: Date,
): Promise<DigestPlan | null> {
  const context = await loadDigestRunContext(db, searchRunId);
  if (!context) return null;
  return planDigest(context, now);
}
