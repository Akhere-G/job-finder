import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { deleteNonTechJobs } from "../../../lib/jobs/delete-non-tech-jobs";
import { accountFactories } from "../db/account-factories";
import { createDigestSearch, recordApplication } from "../db/digest-fixtures";
import { testFactories } from "../db/factories";
import { insertMatch, insertRun } from "../db/search-run-fixtures";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const catalogue = testFactories(testDb);

const NOW = new Date("2026-12-24T09:00:00.000Z");
const CLOSED_EARLIER = new Date("2026-12-01T09:00:00.000Z");
const PAGE_SIZE = 2;
const UNREFERENCED_NON_TECH_TITLES = [
  "Account Executive",
  "Thai Chef",
  "Talent Partner",
];

async function createCatalogue() {
  const activeBoard = await catalogue.employerBoards.create();
  const retiredBoard = await catalogue.employerBoards.create({
    active: false,
    disabledReason: "retired",
  });
  const engineer = await catalogue.jobs.create({
    boardId: activeBoard.id,
    title: "Backend Engineer",
  });
  await catalogue.jobs.create({
    boardId: activeBoard.id,
    title: "Account Executive",
  });
  const applied = await catalogue.jobs.create({
    boardId: activeBoard.id,
    title: "Office Manager",
  });
  const matched = await catalogue.jobs.create({
    boardId: activeBoard.id,
    title: "Legal Counsel",
    closedAt: CLOSED_EARLIER,
  });
  await catalogue.jobs.create({
    boardId: retiredBoard.id,
    title: "Thai Chef",
    closedAt: CLOSED_EARLIER,
  });
  await catalogue.jobs.create({
    boardId: retiredBoard.id,
    title: "Talent Partner",
  });

  const search = await createDigestSearch();
  await recordApplication(search.userId, applied.id ?? "");
  const run = await insertRun(search.id);
  await insertMatch(run.id, matched.id ?? "");

  return { engineer, applied, matched };
}

async function storedJobs() {
  return testDb.query.jobs.findMany({ orderBy: { id: "asc" } });
}

function cleanup(dryRun: boolean) {
  return deleteNonTechJobs(testDb, { now: NOW, batchSize: PAGE_SIZE, dryRun });
}

describe("deleteNonTechJobs", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("deletes unreferenced non-tech jobs on every board across pages, closes referenced open ones and keeps the rest", async () => {
    const { engineer, applied, matched } = await createCatalogue();

    const result = await cleanup(false);

    expect(result).toEqual({
      scanned: 6,
      deleted: 3,
      closed: 1,
      kept: 1,
      sampleTitles: [],
    });
    expect(await storedJobs()).toMatchObject([
      { id: engineer.id, closedAt: null },
      { id: applied.id, closedAt: NOW },
      { id: matched.id, closedAt: CLOSED_EARLIER },
    ]);
  });

  it("deletes nothing when run a second time", async () => {
    await createCatalogue();
    await cleanup(false);
    const afterFirstRun = await storedJobs();

    const second = await cleanup(false);

    expect(second).toMatchObject({ deleted: 0, closed: 0 });
    expect(await storedJobs()).toEqual(afterFirstRun);
  });

  it("changes nothing on a dry run and reports what would change with the titles that would be deleted", async () => {
    await createCatalogue();
    const before = await storedJobs();

    const result = await cleanup(true);

    expect(result).toMatchObject({ deleted: 3, closed: 1, kept: 1 });
    expect([...result.sampleTitles].sort()).toEqual(
      [...UNREFERENCED_NON_TECH_TITLES].sort(),
    );
    expect(await storedJobs()).toEqual(before);
  });
});
