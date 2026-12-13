import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadJobDetail } from "@/lib/jobs/job-detail";
import { emptyTables, endConnection, testDb } from "../db";
import { testFactories } from "../db/factories";

const factory = testFactories(testDb);
const POSTED_AT = new Date("2026-12-05T09:00:00Z");
const FIRST_SEEN_AT = new Date("2026-12-06T09:00:00Z");
const LAST_SEEN_AT = new Date("2026-12-12T10:00:00Z");
const CLOSED_AT = new Date("2026-12-13T10:00:00Z");

beforeEach(emptyTables);
afterAll(endConnection);

describe("job detail", () => {
  it("reads a job with its employer, published fields and job-specific check time", async () => {
    const employer = await factory.employers.create({
      name: "Acme Engineering",
      websiteUrl: "https://acme.example",
    });
    const board = await factory.employerBoards.create({
      employerId: employer.id,
      lastSuccessfulFetchAt: CLOSED_AT,
    });
    const job = await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      locationText: "London, UK",
      workMode: "in_office",
      salaryMin: 52_000,
      salaryMax: 65_000,
      salaryCurrency: "GBP",
      salaryPeriod: "year",
      description: "Build services.\n\nWork with a small team.",
      applyUrl: "https://acme.example/jobs/backend",
      postedAt: POSTED_AT,
      firstSeenAt: FIRST_SEEN_AT,
      lastSeenAt: LAST_SEEN_AT,
    });

    await expect(loadJobDetail(testDb, job.id)).resolves.toEqual({
      title: job.title,
      employerName: employer.name,
      location: job.locationText,
      workMode: "in-office",
      salary: { min: 52_000, max: 65_000, currency: "GBP", period: "year" },
      description: job.description,
      source: "ashby",
      applyUrl: job.applyUrl,
      postedAt: POSTED_AT.toISOString(),
      firstSeenAt: FIRST_SEEN_AT.toISOString(),
      lastCheckedAt: LAST_SEEN_AT.toISOString(),
      closed: false,
    });
  });

  it.each(["not-a-uuid", "00000000-0000-4000-8000-000000000099"])(
    "returns no job for %s",
    async (jobId) => {
      await expect(loadJobDetail(testDb, jobId)).resolves.toBeNull();
    },
  );

  it("retains the last observation time for a closed posting on a retired board", async () => {
    const board = await factory.employerBoards.create({
      active: false,
      disabledReason: "retired",
    });
    const job = await factory.jobs.create({
      boardId: board.id,
      description: "Original description.",
      lastSeenAt: LAST_SEEN_AT,
      closedAt: CLOSED_AT,
    });

    await expect(loadJobDetail(testDb, job.id)).resolves.toMatchObject({
      title: job.title,
      description: job.description,
      closed: true,
      applyUrl: null,
      lastCheckedAt: LAST_SEEN_AT.toISOString(),
    });
  });

  it("omits postings removed at the employer's request", async () => {
    const board = await factory.employerBoards.create({
      active: false,
      disabledReason: "removed_on_request",
    });
    const job = await factory.jobs.create({
      boardId: board.id,
      closedAt: CLOSED_AT,
    });

    await expect(loadJobDetail(testDb, job.id)).resolves.toBeNull();
  });

  it("keeps unavailable facts empty and never returns an unapproved URL", async () => {
    const job = await factory.jobs.create({
      applyUrl: "https://elsewhere.example/jobs/123",
    });

    await expect(loadJobDetail(testDb, job.id)).resolves.toMatchObject({
      closed: false,
      applyUrl: null,
      location: null,
      workMode: "unspecified",
      salary: null,
      description: null,
      postedAt: null,
    });
  });
});
