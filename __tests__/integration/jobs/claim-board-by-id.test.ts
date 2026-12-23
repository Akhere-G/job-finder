import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { EmployerBoard } from "../../../db/employer-schema";
import { claimBoardById } from "../../../lib/jobs/refresh-board";
import { testFactories } from "../db/factories";
import { emptyTables, endConnection, testDb } from "../db";

const factory = testFactories(testDb);

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const WINTER_NOW = new Date("2026-12-22T05:00:00.000Z");
const WINTER_RUN_DATE = "2026-12-22";
const WINTER_FETCH_UNDER_A_DAY_AGO = new Date("2026-12-21T05:01:00.000Z");
const WINTER_FETCH_AFTER_MIDNIGHT = new Date("2026-12-22T00:10:00.000Z");
const SUMMER_NOW = new Date("2026-07-02T04:00:00.000Z");
const SUMMER_RUN_DATE = "2026-07-02";
const SUMMER_FETCH_LONDON_SAME_DAY = new Date("2026-07-01T23:30:00.000Z");
const SUMMER_FETCH_LONDON_PREVIOUS_DAY = new Date("2026-07-01T22:30:00.000Z");
const UNKNOWN_BOARD_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_LEASE_TOKEN = "22222222-2222-4222-8222-222222222222";

async function createBoard(overrides: Partial<EmployerBoard> = {}) {
  const created = await factory.employerBoards.create(overrides);
  if (!created.id) throw new Error("Board was not created");
  return created.id;
}

async function storedBoard(id: string) {
  const board = await testDb.query.employerBoards.findFirst({ where: { id } });
  if (!board) throw new Error("Board not found");
  return board;
}

describe("claimBoardById", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("claims a board last fetched on the previous London day even though that was under 24 hours ago", async () => {
    const id = await createBoard({
      lastSuccessfulFetchAt: WINTER_FETCH_UNDER_A_DAY_AGO,
    });

    const claimed = await claimBoardById(
      testDb,
      id,
      WINTER_NOW,
      WINTER_RUN_DATE,
    );

    expect(claimed).toMatchObject({
      id,
      fetchLeaseToken: expect.any(String),
      lastAttemptAt: WINTER_NOW,
    });
    expect(claimed?.fetchLeaseExpiresAt?.getTime()).toBeGreaterThan(
      WINTER_NOW.getTime(),
    );
  });

  it("claims a board that has never been fetched", async () => {
    const id = await createBoard({ lastSuccessfulFetchAt: null });

    const claimed = await claimBoardById(
      testDb,
      id,
      WINTER_NOW,
      WINTER_RUN_DATE,
    );

    expect(claimed?.id).toBe(id);
  });

  it("claims a board fetched at 23:30 London time on the day before the run date in summer", async () => {
    const id = await createBoard({
      lastSuccessfulFetchAt: SUMMER_FETCH_LONDON_PREVIOUS_DAY,
    });

    const claimed = await claimBoardById(
      testDb,
      id,
      SUMMER_NOW,
      SUMMER_RUN_DATE,
    );

    expect(claimed?.id).toBe(id);
  });

  it.each([
    [
      "after London midnight on the run date in winter",
      WINTER_FETCH_AFTER_MIDNIGHT,
      WINTER_NOW,
      WINTER_RUN_DATE,
    ],
    [
      "at 23:30 UTC on 1 July, which is already 2 July in London",
      SUMMER_FETCH_LONDON_SAME_DAY,
      SUMMER_NOW,
      SUMMER_RUN_DATE,
    ],
  ])(
    "returns null and leaves the board alone when it was last fetched %s",
    async (_description, lastSuccessfulFetchAt, now, runDate) => {
      const id = await createBoard({ lastSuccessfulFetchAt });

      const claimed = await claimBoardById(testDb, id, now, runDate);

      expect(claimed).toBeNull();
      expect(await storedBoard(id)).toMatchObject({
        fetchLeaseToken: null,
        fetchLeaseExpiresAt: null,
        lastAttemptAt: null,
      });
    },
  );

  it("returns null for an inactive board", async () => {
    const id = await createBoard({
      active: false,
      disabledReason: "Too many consecutive fetch failures",
    });

    expect(
      await claimBoardById(testDb, id, WINTER_NOW, WINTER_RUN_DATE),
    ).toBeNull();
  });

  it("returns null for an unknown board", async () => {
    expect(
      await claimBoardById(
        testDb,
        UNKNOWN_BOARD_ID,
        WINTER_NOW,
        WINTER_RUN_DATE,
      ),
    ).toBeNull();
  });

  it("returns null while another worker holds an unexpired lease and claims again once it has expired", async () => {
    const id = await createBoard({
      fetchLeaseToken: OTHER_LEASE_TOKEN,
      fetchLeaseExpiresAt: new Date(WINTER_NOW.getTime() + 2 * MINUTE_MS),
    });

    const whileHeld = await claimBoardById(
      testDb,
      id,
      WINTER_NOW,
      WINTER_RUN_DATE,
    );
    const afterExpiry = await claimBoardById(
      testDb,
      id,
      new Date(WINTER_NOW.getTime() + HOUR_MS),
      WINTER_RUN_DATE,
    );

    expect(whileHeld).toBeNull();
    expect(afterExpiry?.id).toBe(id);
  });

  it("lets only one of two simultaneous claims win", async () => {
    const id = await createBoard({
      lastSuccessfulFetchAt: WINTER_FETCH_UNDER_A_DAY_AGO,
    });

    const claims = await Promise.all([
      claimBoardById(testDb, id, WINTER_NOW, WINTER_RUN_DATE),
      claimBoardById(testDb, id, WINTER_NOW, WINTER_RUN_DATE),
    ]);

    expect(claims.filter((claim) => claim !== null)).toHaveLength(1);
  });
});
