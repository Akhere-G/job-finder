import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applications } from "../../../db/application-schema";
import { userActivityDays } from "../../../db/activity-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { searchRuns } from "../../../db/search-run-schema";
import { collectBetaMetrics } from "../../../lib/metrics/beta-metrics";
import { pruneActivityDays } from "../../../lib/metrics/prune-activity-days";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createFreshBoard,
  createJob,
  createSavedSearch,
  insertRun,
} from "../db/search-run-fixtures";

const accountsFactory = accountFactories(testDb);

afterAll(endConnection);

const NOW = new Date("2026-12-21T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function at(date: string): Date {
  return new Date(`${date}T10:00:00.000Z`);
}

async function createUser(createdOn: string, email: string) {
  const user = await accountsFactory.users.create({
    email,
    createdAt: at(createdOn),
  });
  if (!user.id) throw new Error("User was not created");
  return user.id;
}

async function recordDays(userId: string, days: string[]) {
  for (const day of days) {
    await testDb.insert(userActivityDays).values({ userId, day });
  }
}

async function addSearch(
  userId: string,
  status: typeof savedSearches.$inferInsert.status,
) {
  return createSavedSearch({ userId, status });
}

async function addRun(savedSearchId: string, requestedOn: string) {
  return insertRun(savedSearchId, { requestedAt: at(requestedOn) });
}

describe("beta metrics", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
  });

  async function seedBetaCohort() {
    const first = await createUser("2026-12-01", "first@example.com");
    const second = await createUser("2026-12-01", "second@example.com");
    const third = await createUser("2026-12-10", "third@example.com");
    const fourth = await createUser("2026-12-15", "fourth@example.com");

    await recordDays(first, ["2026-12-01", "2026-12-03"]);
    await recordDays(second, ["2026-12-01", "2026-12-09"]);
    await recordDays(third, ["2026-12-10", "2026-12-16"]);
    await recordDays(fourth, ["2026-12-15"]);

    await accountsFactory.profiles.create({
      userId: first,
      onboardedAt: at("2026-12-01"),
    });
    await accountsFactory.profiles.create({ userId: second });
    await accountsFactory.profiles.create({
      userId: third,
      onboardedAt: at("2026-12-10"),
    });

    const firstActive = await addSearch(first, "active");
    await addSearch(first, "active");
    await addSearch(first, "paused");
    const secondActive = await addSearch(second, "active");
    await addSearch(second, "archived");
    await addSearch(third, "active");

    await addRun(firstActive.id, "2026-12-15");
    await addRun(firstActive.id, "2026-12-16");
    await addRun(firstActive.id, "2026-12-21");
    await addRun(secondActive.id, "2026-12-17");
    await addRun(secondActive.id, "2026-09-01");

    const board = await createFreshBoard();
    const jobs = [
      await createJob(board.id, { externalId: "m1" }),
      await createJob(board.id, { externalId: "m2" }),
      await createJob(board.id, { externalId: "m3" }),
      await createJob(board.id, { externalId: "m4" }),
    ];
    const statuses = [
      "applied",
      "applied",
      "user_withdrew",
      "not_applied",
    ] as const;
    for (const [index, job] of jobs.entries()) {
      await testDb.insert(applications).values({
        userId: index % 2 === 0 ? first : second,
        jobId: job.id,
        status: statuses[index],
        statusChangedAt: NOW,
        createdAt: NOW,
        updatedAt: NOW,
      });
    }
    return { first, second, third, fourth };
  }

  it("reports sign-ups, onboarding completions and early return visits as counts", async () => {
    await seedBetaCohort();

    const metrics = await collectBetaMetrics(testDb, NOW);

    expect(metrics.signUps).toBe(4);
    expect(metrics.onboardingCompletions).toBe(2);
    expect(metrics.activeOnTwoDaysWithinSevenDaysOfSignUp).toBe(2);
  });

  it("reports saved searches by status as search and user counts", async () => {
    await seedBetaCohort();

    const metrics = await collectBetaMetrics(testDb, NOW);

    expect(metrics.savedSearches).toEqual({
      active: { searches: 4, users: 3 },
      paused: { searches: 1, users: 1 },
      archived: { searches: 1, users: 1 },
    });
    expect(metrics.usersWithSeveralActiveSearches).toBe(1);
  });

  it("reports runs per week, newest weeks only, with the weeks starting on Monday", async () => {
    await seedBetaCohort();

    const metrics = await collectBetaMetrics(testDb, NOW);

    expect(metrics.runsPerWeek).toEqual([
      { weekStart: "2026-12-14", runs: 3, searches: 2 },
      { weekStart: "2026-12-21", runs: 1, searches: 1 },
    ]);
  });

  it("reports applications by every status, including those with none", async () => {
    await seedBetaCohort();

    const metrics = await collectBetaMetrics(testDb, NOW);

    expect(metrics.applicationsByStatus).toEqual({
      not_applied: 1,
      applied: 2,
      user_withdrew: 1,
      company_rejected: 0,
    });
  });

  it("reports zeros when nothing has happened yet", async () => {
    const metrics = await collectBetaMetrics(testDb, NOW);

    expect(metrics).toMatchObject({
      signUps: 0,
      onboardingCompletions: 0,
      activeOnTwoDaysWithinSevenDaysOfSignUp: 0,
      runsPerWeek: [],
      applicationsByStatus: {
        not_applied: 0,
        applied: 0,
        user_withdrew: 0,
        company_rejected: 0,
      },
    });
  });

  it("contains counts only: no emails, names or IDs", async () => {
    const ids = await seedBetaCohort();

    const text = JSON.stringify(await collectBetaMetrics(testDb, NOW));

    for (const forbidden of ["@example.com", "User ", ...Object.values(ids)]) {
      expect(text).not.toContain(forbidden);
    }
  });

  it("changes no data", async () => {
    await seedBetaCohort();
    const count = async () => ({
      users: (await testDb.query.users.findMany()).length,
      runs: (await testDb.select().from(searchRuns)).length,
      applications: (await testDb.select().from(applications)).length,
    });
    const before = await count();

    await collectBetaMetrics(testDb, NOW);

    expect(await count()).toEqual(before);
  });
});

describe("pruning activity days", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
  });

  it("deletes activity days older than 90 days and keeps the rest", async () => {
    const userId = await createUser("2026-06-01", "old@example.com");
    const cutoff = new Date(NOW.getTime() - 90 * DAY_MS)
      .toISOString()
      .slice(0, 10);
    await recordDays(userId, [
      "2026-09-01",
      "2026-09-21",
      cutoff,
      "2026-12-21",
    ]);

    const deleted = await pruneActivityDays(testDb, NOW);

    expect(deleted).toBe(2);
    const remaining = await testDb.select().from(userActivityDays);
    expect(remaining.map(({ day }) => day).sort()).toEqual([
      cutoff,
      "2026-12-21",
    ]);
  });

  it("deletes nothing when every day is recent", async () => {
    const userId = await createUser("2026-12-01", "recent@example.com");
    await recordDays(userId, ["2026-12-20", "2026-12-21"]);

    expect(await pruneActivityDays(testDb, NOW)).toBe(0);
  });
});

describe("indexes behind the metrics queries", () => {
  async function indexDefinitions(table: string): Promise<string[]> {
    const result = await testDb.execute<{ indexdef: string }>(
      sql`SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = ${table}`,
    );
    return result.rows.map(({ indexdef }) => indexdef);
  }

  it.each([
    ["user_activity_days", "day"],
    ["profiles", "onboarded_at"],
    ["search_runs", "requested_at"],
  ])("%s has an index that starts with %s", async (table, column) => {
    const definitions = await indexDefinitions(table);

    expect(
      definitions.some((definition) =>
        new RegExp(`\\(${column}[,) ]`).test(definition),
      ),
    ).toBe(true);
  });
});
