import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { reclassifyLocations } from "../../../lib/jobs/reclassify-locations";
import { testFactories } from "../db/factories";
import { emptyTables, endConnection, testDb } from "../db";

const catalogue = testFactories(testDb);

const PAGE_SIZE = 1;

async function storedLocations() {
  const rows = await testDb.query.jobs.findMany({ orderBy: { id: "asc" } });
  return rows.map(({ locationText, locationScope, locationPlaces }) => ({
    locationText,
    locationScope,
    locationPlaces,
  }));
}

describe("reclassifyLocations", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("moves unknown jobs whose stored text now matches out of unknown across pages and leaves the rest", async () => {
    const board = await catalogue.employerBoards.create();
    await catalogue.jobs.create({
      boardId: board.id,
      locationText: "Home based - EMEA",
    });
    await catalogue.jobs.create({ boardId: board.id, locationText: "Milan" });
    await catalogue.jobs.create({
      boardId: board.id,
      locationText: "N/A",
      locationScope: "uk",
      locationPlaces: [],
    });
    await catalogue.jobs.create({ boardId: board.id, locationText: "Europe" });

    const result = await reclassifyLocations(testDb, { batchSize: PAGE_SIZE });

    expect(result).toEqual({ scanned: 3, reclassified: 2 });
    expect(await storedLocations()).toEqual([
      {
        locationText: "Home based - EMEA",
        locationScope: "remote_uk_eligible",
        locationPlaces: [],
      },
      { locationText: "Milan", locationScope: "non_uk", locationPlaces: [] },
      { locationText: "N/A", locationScope: "uk", locationPlaces: [] },
      { locationText: "Europe", locationScope: "unknown", locationPlaces: [] },
    ]);
  });

  it("rejects a batch size below one", async () => {
    await expect(
      reclassifyLocations(testDb, { batchSize: 0 }),
    ).rejects.toThrow();
  });
});
