import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { classifyEmploymentTypes } from "../../../lib/jobs/classify-employment-types";
import { testFactories } from "../db/factories";
import { emptyTables, endConnection, testDb } from "../db";

const catalogue = testFactories(testDb);

const PAGE_SIZE = 1;

async function storedTypes() {
  const rows = await testDb.query.jobs.findMany({ orderBy: { id: "asc" } });
  return rows.map(({ title, employmentType }) => ({ title, employmentType }));
}

describe("classifyEmploymentTypes", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("sets the employment type of every stored job across pages and counts the changes", async () => {
    const board = await catalogue.employerBoards.create();
    await catalogue.jobs.create({
      boardId: board.id,
      title: "Contract Data Engineer",
    });
    await catalogue.jobs.create({
      boardId: board.id,
      title: "Data Engineer",
      description: "This is a permanent position.",
    });
    await catalogue.jobs.create({
      boardId: board.id,
      title: "Frontend Engineer",
      salaryPeriod: "day",
      employmentType: "contract",
    });
    await catalogue.jobs.create({ boardId: board.id, title: "SRE" });

    const result = await classifyEmploymentTypes(testDb, {
      batchSize: PAGE_SIZE,
    });

    expect(result).toEqual({ scanned: 4, classified: 2 });
    expect(await storedTypes()).toEqual([
      { title: "Contract Data Engineer", employmentType: "contract" },
      { title: "Data Engineer", employmentType: "permanent" },
      { title: "Frontend Engineer", employmentType: "contract" },
      { title: "SRE", employmentType: "unknown" },
    ]);
  });

  it("rejects a batch size below one", async () => {
    await expect(
      classifyEmploymentTypes(testDb, { batchSize: 0 }),
    ).rejects.toThrow();
  });
});
