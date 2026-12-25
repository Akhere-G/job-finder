import type {
  Contribution,
  RulesV2Weights,
  ScorableJob,
} from "./scoring-types";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = 7;
const MONTH_DAYS = 30;

export function recency(
  job: Pick<ScorableJob, "postedAt" | "firstSeenAt">,
  now: Date,
  weights: RulesV2Weights,
): Contribution | undefined {
  const listedAt = job.postedAt ?? job.firstSeenAt;
  const ageDays = Math.max(0, now.getTime() - listedAt.getTime()) / DAY_MS;
  if (ageDays <= WEEK_DAYS) {
    return {
      feature: "recency",
      points: weights.recentWeek,
      reason: job.postedAt
        ? "Posted in the last week"
        : "Found in the last week",
    };
  }
  if (ageDays <= MONTH_DAYS) {
    return { feature: "recency", points: weights.recentMonth };
  }
}
