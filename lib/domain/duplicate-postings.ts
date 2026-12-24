import { normaliseText } from "./normalise-text";

export type PostingIdentity = {
  id: string;
  employerId: string;
  title: string;
  locationText: string | null;
  firstSeenAt: Date;
};

export type CollapsedPosting<Job> = { job: Job; collapsedCount: number };

const KEY_SEPARATOR = "\u0000";

export function postingKey(job: PostingIdentity): string {
  return [
    job.employerId,
    normaliseText(job.title),
    normaliseText(job.locationText ?? ""),
  ].join(KEY_SEPARATOR);
}

function isNewer(candidate: PostingIdentity, current: PostingIdentity) {
  const seenDiff =
    candidate.firstSeenAt.getTime() - current.firstSeenAt.getTime();
  if (seenDiff !== 0) return seenDiff > 0;
  return candidate.id < current.id;
}

export function collapseDuplicatePostings<Job extends PostingIdentity>(
  jobs: readonly Job[],
): CollapsedPosting<Job>[] {
  const groups = new Map<string, { index: number; job: Job; size: number }>();
  jobs.forEach((job, index) => {
    const key = postingKey(job);
    const group = groups.get(key);
    if (!group) {
      groups.set(key, { index, job, size: 1 });
      return;
    }
    group.size += 1;
    if (isNewer(job, group.job)) {
      group.job = job;
      group.index = index;
    }
  });

  const kept = [...groups.values()].sort((a, b) => a.index - b.index);
  const collapsed: CollapsedPosting<Job>[] = [];
  for (const { job, size } of kept) {
    collapsed.push({ job, collapsedCount: size - 1 });
  }
  return collapsed;
}
