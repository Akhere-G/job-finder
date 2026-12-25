import { and, desc, asc, eq, inArray } from "drizzle-orm";
import {
  applications,
  dailyMatches,
  employerBoards,
  jobs,
  matchRuns,
  notificationJobs,
  notifications,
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

export type DigestRunContext = DigestCandidate & { userId: string };

async function readRunContext(db: Reader, matchRunId: string) {
  const [row] = await db
    .select({
      status: matchRuns.status,
      runDate: matchRuns.runDate,
      userId: users.id,
      emailDigestsEnabled: users.emailDigestsEnabled,
      emailVerified: users.emailVerified,
    })
    .from(matchRuns)
    .innerJoin(users, eq(users.id, matchRuns.userId))
    .where(eq(matchRuns.id, matchRunId));
  return row;
}

function readDailyMatchesOf(db: Reader, userId: string, matchedOn: string) {
  return db
    .select({
      jobId: dailyMatches.jobId,
      closedAt: jobs.closedAt,
      boardLastSuccessfulFetchAt: employerBoards.lastSuccessfulFetchAt,
    })
    .from(dailyMatches)
    .innerJoin(jobs, eq(jobs.id, dailyMatches.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .where(
      and(
        eq(dailyMatches.userId, userId),
        eq(dailyMatches.matchedOn, matchedOn),
      ),
    )
    .orderBy(desc(dailyMatches.score), asc(dailyMatches.jobId));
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
  userId: string,
): Promise<Set<string>> {
  const rows = await db
    .select({ jobId: notificationJobs.jobId })
    .from(notificationJobs)
    .innerJoin(
      notifications,
      eq(notifications.id, notificationJobs.notificationId),
    )
    .where(eq(notifications.userId, userId));
  const jobIds = new Set<string>();
  for (const { jobId } of rows) jobIds.add(jobId);
  return jobIds;
}

export async function loadDigestRunContext(
  db: Reader,
  matchRunId: string,
): Promise<DigestRunContext | null> {
  const context = await readRunContext(db, matchRunId);
  if (!context) return null;

  const matchRows = await readDailyMatchesOf(
    db,
    context.userId,
    context.runDate,
  );
  const jobIds: string[] = [];
  for (const row of matchRows) jobIds.push(row.jobId);
  const ownApplications = await readApplications(db, context.userId, jobIds);
  const notifiedJobIds = await readNotifiedJobIds(db, context.userId);

  const matches: DigestRunContext["matches"] = [];
  for (let index = 0; index < matchRows.length; index += 1) {
    const row = matchRows[index];
    matches.push({
      jobId: row.jobId,
      rank: index + 1,
      closed: row.closedAt !== null,
      boardLastSuccessfulFetchAt: row.boardLastSuccessfulFetchAt,
      application: ownApplications.get(row.jobId) ?? null,
      previouslyNotified: notifiedJobIds.has(row.jobId),
    });
  }

  return {
    matchRunId,
    userId: context.userId,
    run: { status: context.status, runDate: context.runDate },
    user: {
      emailDigestsEnabled: context.emailDigestsEnabled,
      emailVerified: context.emailVerified,
    },
    matches,
  };
}

export async function planDigestForRun(
  db: Reader,
  matchRunId: string,
  now: Date,
): Promise<DigestPlan | null> {
  const context = await loadDigestRunContext(db, matchRunId);
  if (!context) return null;
  return planDigest(context, now);
}
