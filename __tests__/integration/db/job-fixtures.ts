import type { Job } from "../../../db/job-schema";
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { classifyLocation } from "../../../lib/domain/classify-location";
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

const catalogue = testFactories(testDb);

export function hoursFrom(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * HOUR_MS);
}

export function minutesFrom(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * MINUTE_MS);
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
