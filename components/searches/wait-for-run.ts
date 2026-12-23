import { readRunStatus } from "./search-requests";

const RUN_POLL_INTERVAL_MS = 2000;
const RUN_POLL_ATTEMPTS = 60;
const UNFINISHED_STATUSES = new Set(["pending", "running"]);

export function isUnfinished(status: string): boolean {
  return UNFINISHED_STATUSES.has(status);
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function waitForRun(
  searchId: string,
  runId: string,
  isCancelled: () => boolean,
): Promise<string | null> {
  for (let attempt = 0; attempt < RUN_POLL_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await pause(RUN_POLL_INTERVAL_MS);
    if (isCancelled()) return null;
    const status = await readRunStatus(searchId, runId);
    if (status && !isUnfinished(status)) return status;
  }
  return null;
}
