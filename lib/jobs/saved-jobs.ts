import * as z from "zod";

const version = 1;
const TIMESTAMP_PRECISION_DIGITS = 3;
const storageKey = `buzzscout:saved-jobs:v${version}`;
const changeEvent = "buzzscout:saved-jobs-changed";

const savedJobSchema = z.object({
  jobId: z.uuid(),
  title: z.string(),
  employerName: z.string(),
  savedAt: z.iso.datetime({ precision: TIMESTAMP_PRECISION_DIGITS }),
});
const savedJobsSchema = z.strictObject({
  version: z.literal(version),
  jobs: z.array(savedJobSchema).refine((jobs) => {
    return new Set(jobs.map((job) => job.jobId)).size === jobs.length;
  }),
});

export type SavedJob = z.infer<typeof savedJobSchema>;

type SavedJobsSnapshot = {
  status: "loading" | "ready" | "unavailable";
  jobs: readonly SavedJob[];
};

const loading: SavedJobsSnapshot = { status: "loading", jobs: [] };
const empty: SavedJobsSnapshot = { status: "ready", jobs: [] };
const unavailable: SavedJobsSnapshot = { status: "unavailable", jobs: [] };

let cachedValue: string | null = null;
let cachedSnapshot = empty;

function parseSavedJobs(value: string | null): SavedJobsSnapshot {
  if (value === null) return empty;

  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    return empty;
  }

  const parsed = savedJobsSchema.safeParse(data);
  return parsed.success ? { status: "ready", jobs: parsed.data.jobs } : empty;
}

export function readSavedJobs(): SavedJobsSnapshot {
  try {
    const value = window.localStorage.getItem(storageKey);
    if (value !== cachedValue) {
      cachedSnapshot = parseSavedJobs(value);
      cachedValue = value;
    }
    return cachedSnapshot;
  } catch {
    return unavailable;
  }
}

export function getServerSavedJobs(): SavedJobsSnapshot {
  return loading;
}

export function subscribeToSavedJobs(onChange: () => void): () => void {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) onChange();
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, onChange);
  };
}

function updateSavedJobs(
  update: (jobs: readonly SavedJob[]) => readonly SavedJob[],
): boolean {
  const snapshot = readSavedJobs();
  if (snapshot.status !== "ready") return false;

  const jobs = update(snapshot.jobs);
  if (jobs === snapshot.jobs) return true;

  try {
    if (jobs.length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ version, jobs }),
      );
    }
  } catch {
    return false;
  }

  window.dispatchEvent(new Event(changeEvent));
  return true;
}

export function saveJob(job: SavedJob): boolean {
  const parsed = savedJobSchema.safeParse(job);
  if (!parsed.success) return false;

  return updateSavedJobs((jobs) => {
    if (jobs.some(({ jobId }) => jobId === job.jobId)) return jobs;

    return [parsed.data, ...jobs].sort(
      (a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt),
    );
  });
}

export function removeSavedJob(jobId: string): boolean {
  return updateSavedJobs((jobs) => {
    if (!jobs.some((job) => job.jobId === jobId)) return jobs;
    return jobs.filter((job) => job.jobId !== jobId);
  });
}

export function clearSavedJobs(): boolean {
  return updateSavedJobs(() => []);
}
