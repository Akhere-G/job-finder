import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  parseSeedData,
  seedEmployersAndBoards,
} from "../../../lib/employers/seed";
import { emptyTables, endConnection, testDb } from "../db";
import { testFactories } from "../db/factories";

const factory = testFactories(testDb);
const ALREADY_CLOSED_AT = new Date("2026-02-01T00:00:00.000Z");

const retiredBoard = {
  provider: "ashby",
  region: "global",
  boardToken: "wayve",
  disabledReason: "retired",
} as const;

const validSeed = [
  {
    name: "Monzo",
    websiteUrl: "https://monzo.com",
    boards: [{ provider: "greenhouse", region: "global", boardToken: "monzo" }],
  },
  {
    name: "Wayve",
    websiteUrl: "https://wayve.ai",
    boards: [{ provider: "ashby", region: "global", boardToken: "wayve" }],
  },
];

async function countRows() {
  const employerRows = await testDb.query.employers.findMany();
  const boardRows = await testDb.query.employerBoards.findMany();
  return { employers: employerRows.length, boards: boardRows.length };
}

describe("seedEmployersAndBoards", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("creates no duplicates when run twice", async () => {
    const data = parseSeedData(validSeed);

    await seedEmployersAndBoards(testDb, data);
    await seedEmployersAndBoards(testDb, data);

    expect(await countRows()).toEqual({ employers: 2, boards: 2 });
  });

  it("reuses an employer whose name differs only by case or spacing", async () => {
    await seedEmployersAndBoards(testDb, parseSeedData(validSeed));

    await seedEmployersAndBoards(
      testDb,
      parseSeedData([
        {
          name: "  monzo ",
          websiteUrl: "https://monzo.com",
          boards: [
            { provider: "greenhouse", region: "global", boardToken: "monzo" },
            { provider: "lever", region: "global", boardToken: "monzo" },
          ],
        },
      ]),
    );

    expect(await countRows()).toEqual({ employers: 2, boards: 3 });
  });

  it("writes the sector, size and sponsor check, and updates them on a later run", async () => {
    const monzo = {
      ...validSeed[0],
      sector: "fintech",
      sizeBand: "enterprise",
      sponsorRegister: { listed: true, checkedOn: "2026-12-26" },
    };
    await seedEmployersAndBoards(testDb, parseSeedData([monzo]));

    const created = await testDb.query.employers.findFirst();
    expect(created).toMatchObject({
      sector: "fintech",
      sizeBand: "enterprise",
      visaSponsorListed: true,
      visaSponsorCheckedOn: "2026-12-26",
    });

    await seedEmployersAndBoards(
      testDb,
      parseSeedData([{ ...validSeed[0], sector: "trading_investment" }]),
    );

    expect(await testDb.query.employers.findFirst()).toMatchObject({
      id: created?.id,
      sector: "trading_investment",
      sizeBand: "unknown",
      visaSponsorListed: null,
      visaSponsorCheckedOn: null,
    });
  });

  it("rejects an unknown provider before writing anything", () => {
    expect(() =>
      parseSeedData([
        {
          name: "Acme",
          websiteUrl: "https://acme.com",
          boards: [{ provider: "", region: "", boardToken: "" }],
        },
      ]),
    ).toThrow();
  });

  it("does not seed an employer whose only board has retired", async () => {
    const data = parseSeedData([
      { name: "Wayve", websiteUrl: "https://wayve.ai", boards: [retiredBoard] },
    ]);

    await seedEmployersAndBoards(testDb, data);

    expect(await countRows()).toEqual({ employers: 0, boards: 0 });
  });

  it("preserves an employer removal request when the seed retires and replaces its board", async () => {
    const employer = await factory.employers.create({ name: "Wayve" });
    const removed = await factory.employerBoards.create({
      employerId: employer.id,
      boardToken: retiredBoard.boardToken,
      active: false,
      disabledReason: "removed_on_request",
    });
    const data = parseSeedData([
      {
        name: "Wayve",
        websiteUrl: "https://wayve.ai",
        boards: [
          retiredBoard,
          { provider: "ashby", region: "global", boardToken: "wayve-new" },
        ],
      },
    ]);

    await seedEmployersAndBoards(testDb, data);

    expect(await testDb.query.employerBoards.findMany()).toMatchObject([
      { id: removed.id, active: false, disabledReason: "removed_on_request" },
    ]);
  });

  it("retires only the matching board and closes its open jobs once", async () => {
    const employer = await factory.employers.create({ name: "Wayve" });
    const board = await factory.employerBoards.create({
      employerId: employer.id,
      boardToken: retiredBoard.boardToken,
    });
    const sibling = await factory.employerBoards.create({
      employerId: employer.id,
      boardToken: retiredBoard.boardToken,
      provider: "greenhouse",
    });
    const openJob = await factory.jobs.create({ boardId: board.id });
    const closedJob = await factory.jobs.create({
      boardId: board.id,
      closedAt: ALREADY_CLOSED_AT,
    });
    const siblingJob = await factory.jobs.create({
      boardId: sibling.id,
      externalSource: sibling.provider,
    });
    const data = parseSeedData([
      { name: "Wayve", websiteUrl: "https://wayve.ai", boards: [retiredBoard] },
    ]);

    await seedEmployersAndBoards(testDb, data);

    expect(
      await testDb.query.employerBoards.findFirst({ where: { id: board.id } }),
    ).toMatchObject({ active: false, disabledReason: "retired" });
    const jobAfterRetirement = await testDb.query.jobs.findFirst({
      where: { id: openJob.id },
    });
    expect(jobAfterRetirement?.closedAt).toBeInstanceOf(Date);

    await seedEmployersAndBoards(testDb, data);

    const boards = await testDb.query.employerBoards.findMany();
    const jobs = await testDb.query.jobs.findMany();
    expect(boards.find(({ id }) => id === sibling.id)).toMatchObject({
      active: true,
      disabledReason: null,
    });
    expect(jobs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: openJob.id,
          closedAt: jobAfterRetirement?.closedAt,
        }),
        expect.objectContaining({
          id: closedJob.id,
          closedAt: ALREADY_CLOSED_AT,
        }),
        expect.objectContaining({ id: siblingJob.id, closedAt: null }),
      ]),
    );
    expect(await countRows()).toEqual({ employers: 1, boards: 2 });
  });
});
