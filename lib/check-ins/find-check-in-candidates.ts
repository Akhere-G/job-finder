import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import { applications, employerBoards, employers, jobs } from "@/db/schema";
import type { Database, Transaction } from "@/db/types";
import {
  checkInCutoffs,
  isCheckInStatus,
  MAX_CHECK_IN_JOBS,
  type CheckInStatus,
} from "@/lib/domain/check-ins";

export type CheckInCandidate = {
  jobId: string;
  title: string;
  company: { id: string; name: string };
  status: CheckInStatus;
  statusChangedAt: Date;
};

export async function findCheckInCandidates(
  db: Database | Transaction,
  userId: string,
  now: Date,
): Promise<CheckInCandidate[]> {
  const cutoffs = checkInCutoffs(now);
  const rows = await db
    .select({
      jobId: applications.jobId,
      status: applications.status,
      statusChangedAt: applications.statusChangedAt,
      title: jobs.title,
      companyId: employers.id,
      companyName: employers.name,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .where(
      and(
        eq(applications.userId, userId),
        or(
          and(
            eq(applications.status, "applied"),
            lte(applications.statusChangedAt, cutoffs.appliedBefore),
          ),
          and(
            eq(applications.status, "interviewing"),
            lte(applications.statusChangedAt, cutoffs.interviewingBefore),
          ),
        ),
        or(
          isNull(applications.lastCheckInAt),
          lte(applications.lastCheckInAt, cutoffs.lastAskedBefore),
        ),
      ),
    )
    .orderBy(asc(applications.statusChangedAt), asc(applications.id))
    .limit(MAX_CHECK_IN_JOBS);

  const candidates: CheckInCandidate[] = [];
  for (const row of rows) {
    if (!isCheckInStatus(row.status)) continue;
    candidates.push({
      jobId: row.jobId,
      title: row.title,
      company: { id: row.companyId, name: row.companyName },
      status: row.status,
      statusChangedAt: row.statusChangedAt,
    });
  }
  return candidates;
}
