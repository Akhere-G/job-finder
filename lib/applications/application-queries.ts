import { publishedSalaryRange } from "@/lib/ats/salary";
import { approvedApplyUrl } from "@/lib/jobs/apply-url";
import { and, count, desc, eq, lt, ne, or } from "drizzle-orm";
import { applications, employerBoards, employers, jobs } from "@/db/schema";
import type { Application } from "@/db/application-schema";
import type { Database, Transaction } from "@/db/types";
import {
  applyApplicationChange,
  type ApplicationChange,
  type ApplicationState,
} from "@/lib/domain/application-transitions";
import type { TrackedApplicationCounts } from "@/lib/domain/tracked-application-counts";
import { isUuid } from "@/lib/searches/saved-search-queries";
import {
  encodeApplicationCursor,
  type ApplicationCursor,
  type ListApplicationsQuery,
} from "./application-input";

export type ApplicationWithJob = {
  application: Application;
  closedAt: Date | null;
};

export type ListedApplication = ApplicationWithJob & {
  title: string;
  company: { id: string; name: string };
  location: string | null;
  salary: ReturnType<typeof publishedSalaryRange>;
  applyUrl: string | null;
  lastCheckedAt: Date;
};

export type ApplicationsPage = {
  applications: ListedApplication[];
  nextCursor: string | null;
};

export async function findJobClosedAt(
  tx: Transaction,
  jobId: string,
): Promise<{ closedAt: Date | null } | undefined> {
  if (!isUuid(jobId)) return;
  const [job] = await tx
    .select({ closedAt: jobs.closedAt })
    .from(jobs)
    .where(eq(jobs.id, jobId));
  return job;
}

function toState(application: Application): ApplicationState {
  return {
    status: application.status,
    reviewState: application.reviewState,
    appliedAt: application.appliedAt,
    statusChangedAt: application.statusChangedAt,
  };
}

function isUnchanged(application: Application, next: ApplicationState) {
  return (
    application.status === next.status &&
    application.reviewState === next.reviewState &&
    application.appliedAt?.getTime() === next.appliedAt?.getTime() &&
    application.statusChangedAt.getTime() === next.statusChangedAt.getTime()
  );
}

async function insertDefaultApplication(
  tx: Transaction,
  userId: string,
  jobId: string,
  now: Date,
): Promise<boolean> {
  const initial = applyApplicationChange(null, {}, now);
  const inserted = await tx
    .insert(applications)
    .values({
      userId,
      jobId,
      ...initial,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .returning({ id: applications.id });
  return inserted.length > 0;
}

async function lockApplication(
  tx: Transaction,
  userId: string,
  jobId: string,
): Promise<Application> {
  const [application] = await tx
    .select()
    .from(applications)
    .where(and(eq(applications.userId, userId), eq(applications.jobId, jobId)))
    .for("update");
  if (!application) throw new Error("Application row missing after insert");
  return application;
}

export async function saveApplication(
  tx: Transaction,
  userId: string,
  jobId: string,
  change: ApplicationChange,
  now: Date,
): Promise<Application & { created: boolean; statusChanged: boolean }> {
  const created = await insertDefaultApplication(tx, userId, jobId, now);
  const current = await lockApplication(tx, userId, jobId);
  const next = applyApplicationChange(toState(current), change, now);
  if (isUnchanged(current, next)) {
    return { ...current, created, statusChanged: false };
  }

  const [updated] = await tx
    .update(applications)
    .set({ ...next, updatedAt: now })
    .where(eq(applications.id, current.id))
    .returning();
  return {
    ...updated,
    created,
    statusChanged: updated.status !== current.status,
  };
}

export async function deleteOwnedApplication(
  db: Database,
  userId: string,
  jobId: string,
): Promise<boolean> {
  if (!isUuid(jobId)) return false;
  const deleted = await db
    .delete(applications)
    .where(and(eq(applications.userId, userId), eq(applications.jobId, jobId)))
    .returning({ id: applications.id });
  return deleted.length > 0;
}

function isTracked() {
  return or(
    eq(applications.reviewState, "saved"),
    ne(applications.status, "not_applied"),
  );
}

function isOlderThan({ updatedAt, id }: ApplicationCursor) {
  return or(
    lt(applications.updatedAt, updatedAt),
    and(eq(applications.updatedAt, updatedAt), lt(applications.id, id)),
  );
}

export async function listOwnedApplications(
  db: Database,
  userId: string,
  { status, reviewState, tracked, limit, cursor }: ListApplicationsQuery,
): Promise<ApplicationsPage> {
  const rows = await db
    .select({
      application: applications,
      closedAt: jobs.closedAt,
      title: jobs.title,
      locationText: jobs.locationText,
      salaryMin: jobs.salaryMin,
      salaryMax: jobs.salaryMax,
      salaryCurrency: jobs.salaryCurrency,
      salaryPeriod: jobs.salaryPeriod,
      applyUrl: jobs.applyUrl,
      externalSource: jobs.externalSource,
      lastSeenAt: jobs.lastSeenAt,
      companyId: employers.id,
      companyName: employers.name,
      companyWebsiteUrl: employers.websiteUrl,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .where(
      and(
        eq(applications.userId, userId),
        status && eq(applications.status, status),
        reviewState && eq(applications.reviewState, reviewState),
        tracked ? isTracked() : undefined,
        cursor && isOlderThan(cursor),
      ),
    )
    .orderBy(desc(applications.updatedAt), desc(applications.id))
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  const hasMore = rows.length > limit;
  return {
    applications: page.map((row) => ({
      application: row.application,
      closedAt: row.closedAt,
      title: row.title,
      company: { id: row.companyId, name: row.companyName },
      location: row.locationText,
      salary: publishedSalaryRange(row),
      applyUrl:
        row.closedAt === null
          ? (approvedApplyUrl(
              row.applyUrl,
              row.externalSource,
              row.companyWebsiteUrl,
            ) ?? null)
          : null,
      lastCheckedAt: row.lastSeenAt,
    })),
    nextCursor:
      hasMore && last ? encodeApplicationCursor(last.application) : null,
  };
}

export async function countTrackedApplications(
  db: Database,
  userId: string,
): Promise<TrackedApplicationCounts> {
  const rows = await db
    .select({ status: applications.status, total: count() })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .where(and(eq(applications.userId, userId), isTracked()))
    .groupBy(applications.status);

  const counts: TrackedApplicationCounts = {
    all: 0,
    not_applied: 0,
    applied: 0,
    user_withdrew: 0,
    company_rejected: 0,
  };
  for (const { status, total } of rows) {
    counts[status] = total;
    counts.all += total;
  }
  return counts;
}
