import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applications } from "../../../db/application-schema";
import { dailyMatches, matchRuns } from "../../../db/daily-match-schema";
import { readProfileDetails } from "../../../lib/accounts/read-profile-details";
import { listMatchDays, loadMatchDay } from "../../../lib/jobs/daily-jobs";
import { accountFactories } from "../db/account-factories";
import { testFactories } from "../db/factories";
import { seedProfileDetails } from "../db/profile-fixtures";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const factory = testFactories(testDb);
const accounts = accountFactories(testDb);
const NOW = new Date("2026-12-25T09:00:00Z");
const TODAY = "2026-12-25";
const YESTERDAY = "2026-12-24";

async function seedMatch(
  userId: string,
  runIds: Map<string, string>,
  matchedOn: string,
  score: number,
  overrides: { title?: string; closedAt?: Date } = {},
) {
  let runId = runIds.get(matchedOn);
  if (!runId) {
    const [run] = await testDb
      .insert(matchRuns)
      .values({
        userId,
        runDate: matchedOn,
        profileVersion: 1,
        status: "complete",
      })
      .returning({ id: matchRuns.id });
    runId = run.id;
    runIds.set(matchedOn, runId);
  }
  const job = await factory.jobs.create({
    title: overrides.title ?? "Frontend Engineer",
    seniority: "mid",
    locationText: "Reading, UK",
    jobLocationKeys: ["reading"],
    workMode: "hybrid",
    salaryMin: 55_000,
    salaryMax: 70_000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    closedAt: overrides.closedAt ?? null,
  });
  await testDb.insert(dailyMatches).values({
    userId,
    jobId: job.id,
    matchRunId: runId,
    matchedOn,
    score,
    verdict: "strong_match",
    scoringVersion: "daily-rules-v3",
  });
  return job;
}

async function signedInPersonWithProfile() {
  const user = await accounts.users.create();
  await seedProfileDetails(user.id, { version: 1, onboardedAt: NOW });
  const stored = await readProfileDetails(testDb, user.id);
  if (!stored) throw new Error("Profile was not seeded");
  return { userId: user.id, stored };
}

describe("daily jobs", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("lists match days newest first without closed or dismissed jobs", async () => {
    const { userId } = await signedInPersonWithProfile();
    const runs = new Map<string, string>();
    await seedMatch(userId, runs, YESTERDAY, 70);
    await seedMatch(userId, runs, TODAY, 80);
    await seedMatch(userId, runs, TODAY, 60, { closedAt: NOW });
    const dismissed = await seedMatch(userId, runs, TODAY, 50);
    await testDb.insert(applications).values({
      userId,
      jobId: dismissed.id,
      reviewState: "dismissed",
      statusChangedAt: NOW,
    });

    await expect(listMatchDays(testDb, userId)).resolves.toEqual([
      { matchedOn: TODAY, count: 1 },
      { matchedOn: YESTERDAY, count: 1 },
    ]);
  });

  it("loads one day's jobs by score with their assessment and application", async () => {
    const { userId, stored } = await signedInPersonWithProfile();
    const other = await accounts.users.create();
    const runs = new Map<string, string>();
    const second = await seedMatch(userId, runs, TODAY, 60, {
      title: "UI Engineer",
    });
    const first = await seedMatch(userId, runs, TODAY, 90);
    await seedMatch(userId, runs, YESTERDAY, 99);
    await testDb.insert(applications).values({
      userId,
      jobId: second.id,
      status: "saved",
      statusChangedAt: NOW,
    });
    await testDb.insert(applications).values({
      userId: other.id,
      jobId: first.id,
      status: "applied",
      statusChangedAt: NOW,
    });

    const day = await loadMatchDay(testDb, {
      userId,
      matchedOn: TODAY,
      stored,
      now: NOW,
    });

    expect(day.map((job) => job.jobId)).toEqual([first.id, second.id]);
    expect(day[0]).toMatchObject({
      title: "Frontend Engineer",
      location: "Reading, UK",
      workMode: "hybrid",
      verdict: "strong_match",
      application: null,
    });
    expect(day[0].applyUrl).toMatch(/^https:\/\/jobs\.ashbyhq\.com\//);
    expect(day[1].application).toEqual({
      status: "saved",
      reviewState: "opened",
    });
  });
});
