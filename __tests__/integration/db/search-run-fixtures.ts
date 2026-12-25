import { eq } from "drizzle-orm";
import type { Job } from "../../../db/job-schema";
import { jobMatches, searchRuns } from "../../../db/search-run-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { classifyLocation } from "../../../lib/domain/classify-location";
import { accountFactories } from "./account-factories";
import { testFactories } from "./factories";
import { testDb } from "./index";

export const NOW = new Date("2026-12-21T12:00:00.000Z");
export const FRESHNESS_HOURS = 24;
export const MISSING_ID = "00000000-0000-0000-0000-000000000000";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const RICH_LOCATION = "London, UK";

export const CRITERIA = canonicaliseCriteria({
  roles: [{ title: "backend engineer" }],
  location: "london",
  workMode: "remote",
  skills: ["typescript"],
});

const accounts = accountFactories(testDb);
const catalogue = testFactories(testDb);

let runSequence = 0;

export function hoursFrom(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * HOUR_MS);
}

export function minutesFrom(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * MINUTE_MS);
}

export async function createSavedSearch(
  overrides: Partial<typeof savedSearches.$inferInsert> = {},
) {
  const created = await accounts.savedSearches.create({
    criteria: CRITERIA,
    ...overrides,
  });
  if (!created.id) throw new Error("Saved search was not created");
  return { ...created, id: created.id };
}

export async function createBoard(lastSuccessfulFetchAt: Date | null) {
  const created = await catalogue.employerBoards.create({
    lastSuccessfulFetchAt,
  });
  if (!created.id) throw new Error("Board was not created");
  return { ...created, id: created.id };
}

export async function createFreshBoard() {
  return createBoard(hoursFrom(NOW, -1));
}

export async function createStaleBoard() {
  return createBoard(hoursFrom(NOW, -(FRESHNESS_HOURS + 1)));
}

export async function createJob(boardId: string, overrides: Partial<Job> = {}) {
  const { scope, places } = classifyLocation(RICH_LOCATION);
  const created = await catalogue.jobs.create({
    boardId,
    title: "Backend Engineer",
    seniority: "mid",
    locationText: RICH_LOCATION,
    locationScope: scope,
    locationPlaces: places,
    workMode: "remote",
    salaryMin: 50000,
    salaryMax: 60000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    description: "Build services.",
    ...overrides,
  });
  if (!created.id) throw new Error("Job was not created");
  return { ...created, id: created.id };
}

export async function insertRun(
  savedSearchId: string,
  overrides: Partial<typeof searchRuns.$inferInsert> = {},
) {
  runSequence += 1;
  const [run] = await testDb
    .insert(searchRuns)
    .values({
      savedSearchId,
      trigger: "created",
      idempotencyKey: `on-demand:${savedSearchId}:${runSequence}`,
      criteriaVersion: 1,
      criteriaSnapshot: CRITERIA,
      requestedAt: NOW,
      ...overrides,
    })
    .returning();
  return run;
}

export async function insertMatch(
  searchRunId: string,
  jobId: string,
  overrides: Partial<typeof jobMatches.$inferInsert> = {},
) {
  const [match] = await testDb
    .insert(jobMatches)
    .values({
      searchRunId,
      jobId,
      rank: 1,
      finalScore: 50,
      reasons: ["Title matches backend engineer"],
      missingInformation: [],
      createdAt: NOW,
      ...overrides,
    })
    .returning();
  return match;
}

export async function findRun(id: string) {
  const [run] = await testDb
    .select()
    .from(searchRuns)
    .where(eq(searchRuns.id, id));
  return run;
}

export async function findRunsOf(savedSearchId: string) {
  return testDb
    .select()
    .from(searchRuns)
    .where(eq(searchRuns.savedSearchId, savedSearchId));
}

export async function findMatchesOf(searchRunId: string) {
  return testDb
    .select()
    .from(jobMatches)
    .where(eq(jobMatches.searchRunId, searchRunId))
    .orderBy(jobMatches.rank);
}

export async function findSavedSearch(id: string) {
  const [savedSearch] = await testDb
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.id, id));
  return savedSearch;
}
