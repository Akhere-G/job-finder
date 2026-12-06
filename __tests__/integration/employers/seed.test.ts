import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  parseSeedData,
  seedEmployersAndBoards,
} from "../../../lib/employers/seed";
import { emptyTables, endConnection, testDb } from "../db";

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
});
