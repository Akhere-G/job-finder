import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readSavedJobs, removeSavedJob, saveJob } from "@/lib/jobs/saved-jobs";

const key = "buzzscout:saved-jobs:v1";
const job = {
  jobId: "10000000-0000-4000-8000-000000000001",
  title: "Backend Engineer",
  employerName: "Acme Engineering",
  savedAt: "2026-12-13T10:00:00.000Z",
};
const anotherJob = {
  ...job,
  jobId: "10000000-0000-4000-8000-000000000002",
  title: "QA Engineer",
  savedAt: "2026-12-13T11:00:00.000Z",
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("persists only the public fields needed by the saved list and keeps one entry per job", () => {
  const jobWithExtraData = { ...job, searchCriteria: "Private criteria" };

  expect(saveJob(jobWithExtraData)).toBe(true);
  expect(saveJob(anotherJob)).toBe(true);
  expect(saveJob({ ...job, savedAt: anotherJob.savedAt })).toBe(true);

  expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual({
    version: 1,
    jobs: [anotherJob, job],
  });
  expect(readSavedJobs()).toEqual({ status: "ready", jobs: [anotherJob, job] });
});

it("removes a job without changing other saves and restores its original saved date", () => {
  saveJob(job);
  saveJob(anotherJob);

  expect(removeSavedJob(job.jobId)).toBe(true);
  expect(readSavedJobs()).toEqual({ status: "ready", jobs: [anotherJob] });

  expect(saveJob(job)).toBe(true);
  expect(readSavedJobs()).toEqual({ status: "ready", jobs: [anotherJob, job] });
});

it.each([
  ["corrupt JSON", "{"],
  ["an unsupported version", JSON.stringify({ version: 0, jobs: [job] })],
  [
    "invalid job data",
    JSON.stringify({ version: 1, jobs: [{ ...job, jobId: "//unknown" }] }),
  ],
])("discards %s and accepts a new save", (_description, raw) => {
  saveJob(anotherJob);
  localStorage.setItem(key, raw);
  localStorage.setItem("buzzscout:saved-jobs:v0", JSON.stringify([anotherJob]));

  expect(readSavedJobs()).toEqual({ status: "ready", jobs: [] });
  expect(saveJob(job)).toBe(true);
  expect(readSavedJobs()).toEqual({ status: "ready", jobs: [job] });
});

it("handles blocked storage access", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Storage blocked", "SecurityError");
  });

  expect(readSavedJobs()).toEqual({ status: "unavailable", jobs: [] });
  expect(saveJob(job)).toBe(false);
  expect(removeSavedJob(job.jobId)).toBe(false);
});

it("keeps the saved list unchanged when a storage write fails", () => {
  saveJob(job);
  saveJob(anotherJob);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Storage full", "QuotaExceededError");
  });

  expect(removeSavedJob(job.jobId)).toBe(false);
  expect(readSavedJobs()).toEqual({ status: "ready", jobs: [anotherJob, job] });
});
