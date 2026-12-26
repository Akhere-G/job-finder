import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobInsights } from "../../../db/job-insight-schema";
import { jobs } from "../../../db/job-schema";
import type { BoardSnapshot, JobApi } from "../../../lib/ats/job-api";
import type { NormalisedJob } from "../../../lib/ats/job-schema";
import { backfillJobInsights } from "../../../lib/jobs/backfill-job-insights";
import {
  refreshStaleBoards,
  type BoardAdapters,
} from "../../../lib/jobs/refresh-board";
import { testFactories } from "../db/factories";
import { emptyTables, endConnection, testDb } from "../db";

const factory = testFactories(testDb);

const FRESHNESS_HOURS = 24;
const FIRST_REFRESH = new Date("2026-12-20T05:00:00.000Z");
const SECOND_REFRESH = new Date("2026-12-21T06:00:00.000Z");
const BACKFILL_AT = new Date("2026-12-22T05:00:00.000Z");
const EXTERNAL_ID = "insight-job";

const FIRST_DESCRIPTION = [
  "We build payments infrastructure.",
  "Requirements:",
  "- 3+ years of TypeScript and PostgreSQL",
  "- Experience with Kubernetes",
  "Nice to have",
  "- GraphQL",
].join("\n");

const SECOND_DESCRIPTION = [
  "Requirements:",
  "- 5+ years of Go",
  "Nice to have",
  "- Kafka",
].join("\n");

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function buildJob(overrides: Partial<NormalisedJob> = {}): NormalisedJob {
  return {
    externalSource: "ashby",
    externalId: EXTERNAL_ID,
    title: "Senior Backend Engineer",
    seniority: "unknown",
    locationText: "London or Manchester, UK",
    locationScope: "unknown",
    locationPlaces: [],
    locationHints: [],
    workMode: "hybrid",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    description: FIRST_DESCRIPTION,
    applyUrl: `https://jobs.ashbyhq.com/example/${EXTERNAL_ID}`,
    postedAt: null,
    ...overrides,
  };
}

function adaptersReturning(job: NormalisedJob): BoardAdapters {
  const adapter: JobApi = {
    async fetchBoard(): Promise<BoardSnapshot> {
      return { complete: true, jobs: [job] };
    },
  };
  return { greenhouse: adapter, lever: adapter, ashby: adapter };
}

async function refreshAt(now: Date, job: NormalisedJob) {
  const outcomes = await refreshStaleBoards(testDb, adaptersReturning(job), {
    now,
    freshnessHours: FRESHNESS_HOURS,
  });
  return [...outcomes.values()].map((outcome) => outcome.result);
}

async function storedJob() {
  const [job] = await testDb
    .select({ id: jobs.id, jobLocationKeys: jobs.jobLocationKeys })
    .from(jobs)
    .where(eq(jobs.externalId, EXTERNAL_ID));
  if (!job) throw new Error("Job was not stored");
  return job;
}

async function insightFor(jobId: string) {
  const [insight] = await testDb
    .select()
    .from(jobInsights)
    .where(eq(jobInsights.jobId, jobId));
  return insight;
}

beforeEach(async () => {
  await emptyTables();
  await factory.employerBoards.create({ lastSuccessfulFetchAt: null });
});

afterAll(async () => {
  await endConnection();
});

describe("job insights and location keys on board refresh", () => {
  it("stores gazetteer keys and rules insights for an upserted job", async () => {
    expect(await refreshAt(FIRST_REFRESH, buildJob())).toEqual(["refreshed"]);

    const job = await storedJob();
    expect(job.jobLocationKeys).toEqual(["london", "manchester"]);
    expect(await insightFor(job.id)).toMatchObject({
      requiredSkills: ["TypeScript", "PostgreSQL", "Kubernetes"],
      niceToHaveSkills: ["GraphQL"],
      requirements: [
        "3+ years of TypeScript and PostgreSQL",
        "Experience with Kubernetes",
      ],
      minYearsRequired: 3,
      seniorityHint: null,
      inputHash: sha256(FIRST_DESCRIPTION),
      extractor: "rules",
      extractedAt: FIRST_REFRESH,
    });
  });

  it("keeps the stored insight while the description is unchanged", async () => {
    await refreshAt(FIRST_REFRESH, buildJob());
    await refreshAt(SECOND_REFRESH, buildJob());

    const insight = await insightFor((await storedJob()).id);
    expect(insight?.extractedAt).toEqual(FIRST_REFRESH);
  });

  it("re-extracts when the description changes and clears the old sections", async () => {
    await refreshAt(FIRST_REFRESH, buildJob());
    await testDb
      .update(jobInsights)
      .set({ benefits: ["Old perk"], sectionsVersion: 1 });
    await refreshAt(
      SECOND_REFRESH,
      buildJob({ description: SECOND_DESCRIPTION }),
    );

    expect(await insightFor((await storedJob()).id)).toMatchObject({
      requiredSkills: ["Go"],
      niceToHaveSkills: ["Kafka"],
      minYearsRequired: 5,
      inputHash: sha256(SECOND_DESCRIPTION),
      extractedAt: SECOND_REFRESH,
      benefits: null,
      sectionsVersion: 0,
    });
  });

  it("stores no insight for a job without a description", async () => {
    await refreshAt(FIRST_REFRESH, buildJob({ description: null }));

    expect(await insightFor((await storedJob()).id)).toBeUndefined();
  });

  it("gives a non-UK job no location keys", async () => {
    await refreshAt(
      FIRST_REFRESH,
      buildJob({ locationText: "Cambridge, MA, United States" }),
    );

    expect((await storedJob()).jobLocationKeys).toEqual([]);
  });
});

describe("backfillJobInsights", () => {
  it("fills keys and insights for stored jobs and skips current ones", async () => {
    const job = await factory.jobs.create({
      locationText: "Reading, Berkshire",
      locationScope: "uk",
      locationPlaces: [],
      description: FIRST_DESCRIPTION,
    });

    const first = await backfillJobInsights(testDb, {
      now: BACKFILL_AT,
      batchSize: 1,
    });
    const second = await backfillJobInsights(testDb, {
      now: SECOND_REFRESH,
      batchSize: 1,
    });

    const [stored] = await testDb
      .select({ jobLocationKeys: jobs.jobLocationKeys })
      .from(jobs)
      .where(eq(jobs.id, job.id ?? ""));
    expect(stored?.jobLocationKeys).toEqual(["reading"]);
    expect(await insightFor(job.id ?? "")).toMatchObject({
      inputHash: sha256(FIRST_DESCRIPTION),
      extractedAt: BACKFILL_AT,
    });
    expect(first).toEqual({ scanned: 1, extracted: 1 });
    expect(second).toEqual({ scanned: 1, extracted: 0 });
  });
});
