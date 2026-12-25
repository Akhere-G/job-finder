import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applications } from "../../../db/application-schema";
import type { NormalisedJob } from "../../../lib/ats/job-schema";
import type { BoardSnapshot, JobApi } from "../../../lib/ats/job-api";
import { listOwnedApplications } from "../../../lib/applications/application-queries";
import {
  refreshStaleBoards,
  type BoardAdapters,
} from "../../../lib/jobs/refresh-board";
import { accountFactories } from "../db/account-factories";
import { testFactories } from "../db/factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const catalogue = testFactories(testDb);
const accounts = accountFactories(testDb);

const HOUR_MS = 60 * 60 * 1000;
const NOW = new Date("2026-12-06T12:00:00.000Z");
const FRESHNESS_HOURS = 24;
const APPLIED_AT = new Date("2026-12-04T09:00:00.000Z");
const RECORD_UPDATED_AT = new Date("2026-12-05T09:00:00.000Z");

function hoursFrom(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * HOUR_MS);
}

function buildJob(externalId: string): NormalisedJob {
  return {
    externalSource: "ashby",
    externalId,
    title: `Backend Engineer ${externalId}`,
    seniority: "unknown",
    locationText: "London, UK",
    locationScope: "unknown",
    locationPlaces: [],
    locationHints: [],
    workMode: "unspecified",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    description: "Build things.",
    applyUrl: `https://jobs.ashbyhq.com/example/${externalId}`,
    postedAt: null,
  };
}

function adaptersFor(ids: () => string[]): BoardAdapters {
  const adapter: JobApi = {
    fetchBoard: async (): Promise<BoardSnapshot> => ({
      complete: true,
      jobs: ids().map(buildJob),
    }),
  };
  return { greenhouse: adapter, lever: adapter, ashby: adapter };
}

async function applicationOf(userId: string, jobId: string) {
  const [found] = await testDb
    .select()
    .from(applications)
    .where(and(eq(applications.userId, userId), eq(applications.jobId, jobId)));
  return found;
}

describe("a role closing and reopening", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  async function setUpTrackedJob() {
    await catalogue.employerBoards.create({
      lastSuccessfulFetchAt: hoursFrom(NOW, -(FRESHNESS_HOURS + 1)),
    });
    let listed = ["a"];
    const adapters = adaptersFor(() => listed);
    await refreshStaleBoards(testDb, adapters, {
      now: NOW,
      freshnessHours: FRESHNESS_HOURS,
    });
    const [job] = await testDb.query.jobs.findMany();
    const user = await accounts.users.create();
    if (!user.id) throw new Error("User was not created");
    await testDb.insert(applications).values({
      userId: user.id,
      jobId: job.id,
      status: "applied",
      reviewState: "opened",
      appliedAt: APPLIED_AT,
      statusChangedAt: APPLIED_AT,
      createdAt: APPLIED_AT,
      updatedAt: RECORD_UPDATED_AT,
    });
    return {
      userId: user.id,
      jobId: job.id,
      refreshAt: async (now: Date, ids: string[]) => {
        listed = ids;
        await refreshStaleBoards(testDb, adapters, {
          now,
          freshnessHours: FRESHNESS_HOURS,
        });
      },
    };
  }

  it("leaves the user's status and review state alone while the job is closed and shows the job as closed", async () => {
    const { userId, jobId, refreshAt } = await setUpTrackedJob();
    const before = await applicationOf(userId, jobId);

    await refreshAt(hoursFrom(NOW, 25), ["b"]);

    expect(await applicationOf(userId, jobId)).toEqual(before);
    const page = await listOwnedApplications(testDb, userId, { limit: 20 });
    const closed = page.applications.find(
      ({ application }) => application.jobId === jobId,
    );
    expect(closed?.closedAt).not.toBeNull();
  });

  it("leaves the user's status and review state alone when the job reopens and no longer shows it as closed", async () => {
    const { userId, jobId, refreshAt } = await setUpTrackedJob();
    const before = await applicationOf(userId, jobId);

    await refreshAt(hoursFrom(NOW, 25), ["b"]);
    await refreshAt(hoursFrom(NOW, 50), ["a", "b"]);

    expect(await applicationOf(userId, jobId)).toEqual(before);
    const page = await listOwnedApplications(testDb, userId, { limit: 20 });
    const reopened = page.applications.find(
      ({ application }) => application.jobId === jobId,
    );
    expect(reopened?.closedAt).toBeNull();
  });
});
