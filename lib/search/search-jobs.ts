import { db } from "@/db/client";
import { toDatabaseWorkMode } from "@/lib/domain/work-mode";
import type { SearchCriteria } from "./criteria";
import { rankJob } from "./job-ranker";

export async function searchJobs(criteria: SearchCriteria) {
  const workMode = toDatabaseWorkMode(criteria.workMode);

  return db.query.jobs.findMany({
    where: {
      closedAt: { isNull: true },
      locationScope: { ne: "non_uk" },
      ...(workMode !== "unspecified" && {
        workMode: { in: [workMode, "unspecified"] },
      }),
    },
  });
}

export async function searchAndRankJobs(criteria: SearchCriteria) {
  const jobs = await searchJobs(criteria);
  const rankedJobs = jobs.map((job) => ({ job, rank: rankJob(criteria, job) }));
  rankedJobs.sort((a, b) => {
    const scoreDiff = b.rank.score - a.rank.score;
    if (scoreDiff !== 0) return scoreDiff;

    const firstSeenDiff =
      b.job.firstSeenAt.getTime() - a.job.firstSeenAt.getTime();
    return firstSeenDiff;
  });
  return rankedJobs;
}
