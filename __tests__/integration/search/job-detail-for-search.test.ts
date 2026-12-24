import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { loadJobDetailForSearch } from "@/lib/search/job-detail-for-search";
import { emptyTables, endConnection, testDb } from "../db";
import { testFactories } from "../db/factories";

const factory = testFactories(testDb);
const NOW = new Date("2026-12-06T12:00:00.000Z");
const FRESH = new Date("2026-12-06T11:00:00.000Z");
const CRITERIA = searchCriteriaSchema.parse({
  roles: ["Backend Engineer"],
  location: "london",
  workMode: "hybrid",
});
const MORE_FROM_RESULTS_LIMIT = 3;

beforeEach(emptyTables);
afterAll(endConnection);

async function seedCatalogue() {
  const board = await factory.employerBoards.create({
    lastSuccessfulFetchAt: FRESH,
  });
  const job = await factory.jobs.create({
    boardId: board.id,
    title: "Backend Engineer",
    locationText: "London, UK",
    locationScope: "uk",
    locationPlaces: ["London"],
    workMode: "hybrid",
  });
  const others = [];
  for (let index = 0; index < 5; index += 1) {
    others.push(
      await factory.jobs.create({
        boardId: board.id,
        title: `Senior Backend Engineer ${index}`,
        locationText: "London, UK",
        locationScope: "uk",
        locationPlaces: ["London"],
        workMode: "hybrid",
      }),
    );
  }
  return { job, others };
}

describe("job detail for a search", () => {
  it("explains the fit and lists other results from the same search", async () => {
    const { job, others } = await seedCatalogue();

    const detail = await loadJobDetailForSearch(testDb, job.id, CRITERIA, {
      now: () => NOW,
    });

    expect(detail?.job.title).toBe("Backend Engineer");
    expect(detail?.search?.fitSummary).toBe(
      "Matches your role, location and work mode",
    );
    expect(detail?.search?.rows).toContainEqual({
      criterion: "role",
      verdict: "matches",
      detail: "Title matches Backend Engineer",
    });
    const moreIds = detail?.search?.moreFromResults.map(
      (result) => result.jobId,
    );
    expect(moreIds).toHaveLength(MORE_FROM_RESULTS_LIMIT);
    expect(moreIds).not.toContain(job.id);
    for (const id of moreIds ?? []) {
      expect(others.map((other) => other.id)).toContain(id);
    }
  });

  it("returns the job with no search section without criteria", async () => {
    const { job } = await seedCatalogue();

    const detail = await loadJobDetailForSearch(testDb, job.id, null, {
      now: () => NOW,
    });

    expect(detail?.job.title).toBe("Backend Engineer");
    expect(detail?.search).toBeNull();
  });

  it("returns nothing for an unknown job, with or without criteria", async () => {
    await seedCatalogue();
    const unknownId = "00000000-0000-4000-8000-000000000099";

    await expect(
      loadJobDetailForSearch(testDb, unknownId, CRITERIA, { now: () => NOW }),
    ).resolves.toBeNull();
    await expect(
      loadJobDetailForSearch(testDb, "not-a-uuid", null, { now: () => NOW }),
    ).resolves.toBeNull();
  });
});
