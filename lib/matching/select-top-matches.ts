import type { ScoreBreakdown } from "@/lib/domain/hybrid-score";
import type { Rank } from "@/lib/search/job-ranker";

type MatchableJob = { id: string; firstSeenAt: Date };

export type SelectedMatch<Job extends MatchableJob> = {
  rank: number;
  job: Job;
  score: number;
  fitSummary: string;
  reasons: string[];
  missingInformation: string[];
  scoreBreakdown: ScoreBreakdown | null;
};

export function selectTopMatches<Job extends MatchableJob>(
  rankedJobs: readonly {
    job: Job;
    rank: Rank;
    scoreBreakdown?: ScoreBreakdown;
  }[],
  limit: number,
): SelectedMatch<Job>[] {
  const ordered = [...rankedJobs].sort(
    (a, b) =>
      b.rank.score - a.rank.score ||
      b.job.firstSeenAt.getTime() - a.job.firstSeenAt.getTime() ||
      a.job.id.localeCompare(b.job.id),
  );

  return ordered
    .slice(0, limit)
    .map(({ job, rank, scoreBreakdown }, index) => ({
      rank: index + 1,
      job,
      score: rank.score,
      fitSummary: rank.fitSummary,
      reasons: rank.reasons,
      missingInformation: rank.missingInformation,
      scoreBreakdown: scoreBreakdown ?? null,
    }));
}
