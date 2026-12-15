import { EMPLOYER_REMOVAL_REASON } from "@/db/employer-schema";
import type { relations } from "@/db/schema";
import { publishedSalaryRange } from "@/lib/ats/salary";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as z from "zod";
import { approvedApplyUrl } from "./apply-url";

type JobDatabase = Pick<NodePgDatabase<typeof relations>, "query">;

const jobIdSchema = z.uuid();

export async function loadJobDetail(db: JobDatabase, jobId: string) {
  if (!jobIdSchema.safeParse(jobId).success) return null;

  const job = await db.query.jobs.findFirst({
    where: { id: jobId },
    columns: {
      title: true,
      locationText: true,
      workMode: true,
      salaryMin: true,
      salaryMax: true,
      salaryCurrency: true,
      salaryPeriod: true,
      description: true,
      externalSource: true,
      applyUrl: true,
      postedAt: true,
      firstSeenAt: true,
      lastSeenAt: true,
      closedAt: true,
    },
    with: {
      board: {
        columns: { disabledReason: true },
        with: { employer: { columns: { name: true, websiteUrl: true } } },
      },
    },
  });
  const employer = job?.board?.employer;
  if (
    !job ||
    !employer ||
    job.board?.disabledReason === EMPLOYER_REMOVAL_REASON
  ) {
    return null;
  }

  const closed = job.closedAt !== null;
  return {
    title: job.title,
    employerName: employer.name,
    location: job.locationText,
    workMode: toApiWorkMode(job.workMode),
    salary: publishedSalaryRange(job),
    description: job.description,
    source: job.externalSource,
    applyUrl: closed
      ? null
      : (approvedApplyUrl(
          job.applyUrl,
          job.externalSource,
          employer.websiteUrl,
        ) ?? null),
    postedAt: job.postedAt?.toISOString() ?? null,
    firstSeenAt: job.firstSeenAt.toISOString(),
    lastCheckedAt: job.lastSeenAt.toISOString(),
    closed,
  };
}
