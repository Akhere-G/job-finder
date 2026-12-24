import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { EmployerBoard } from "../../../db/employer-schema";
import type { BoardSnapshot, JobApi } from "../../../lib/ats/job-api";
import type { NormalisedJob } from "../../../lib/ats/job-schema";
import type { BoardAdapters } from "../../../lib/jobs/refresh-board";
import { ingestBoard } from "../../../lib/workflow/ingest-board";
import { testFactories } from "../db/factories";
import { emptyTables, endConnection, testDb } from "../db";

const factory = testFactories(testDb);

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const RUN_TIME = new Date("2026-12-22T05:00:00.000Z");
const RUN_DATE = "2026-12-22";
const SUMMER_RUN_TIME = new Date("2026-07-02T04:00:00.000Z");
const SUMMER_RUN_DATE = "2026-07-02";
const LAST_RUN_FETCH = new Date(
  RUN_TIME.getTime() - (24 * HOUR_MS - MINUTE_MS),
);
const SUMMER_FETCH_AFTER_LONDON_MIDNIGHT = new Date("2026-07-01T23:30:00.000Z");
const UNKNOWN_BOARD_ID = "11111111-1111-4111-8111-111111111111";
const LEASE_MS = 2 * MINUTE_MS;
const MAX_ERROR_FRAGMENT = "provider is down";

const NON_TECH_TITLE = "Account Executive";

function buildJob(
  externalId: string,
  title = `Backend Engineer ${externalId}`,
): NormalisedJob {
  return {
    externalSource: "ashby",
    externalId,
    title,
    seniority: "unknown",
    locationText: "London, UK",
    locationScope: "unknown",
    locationPlaces: [],
    locationHints: [],
    workMode: "unspecified",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    description: "Build things.",
    applyUrl: `https://jobs.ashbyhq.com/example/${externalId}`,
    postedAt: null,
  };
}

class FakeAdapter implements JobApi {
  calls = 0;
  constructor(private readonly respond: () => BoardSnapshot | Error) {}

  async fetchBoard(): Promise<BoardSnapshot> {
    this.calls += 1;
    const result = this.respond();
    if (result instanceof Error) throw result;
    return result;
  }
}

function adaptersFor(adapter: JobApi): BoardAdapters {
  return { greenhouse: adapter, lever: adapter, ashby: adapter };
}

function snapshotOf(...ids: string[]) {
  return () => ({
    complete: true,
    jobs: ids.map((id) => buildJob(id)),
  });
}

function depsFor(adapter: JobApi, now: Date = RUN_TIME) {
  return { db: testDb, adapters: adaptersFor(adapter), now: () => now };
}

async function createBoard(
  overrides: Partial<EmployerBoard> = {},
): Promise<{ id: string }> {
  const created = await factory.employerBoards.create({
    lastSuccessfulFetchAt: LAST_RUN_FETCH,
    ...overrides,
  });
  if (!created.id) throw new Error("Board was not created");
  return { id: created.id };
}

async function storedBoard(id: string) {
  const board = await testDb.query.employerBoards.findFirst({ where: { id } });
  if (!board) throw new Error("Board not found");
  return board;
}

describe("ingestBoard", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("fetches the board even though its last fetch was just under 24 hours ago, and counts upserted, closed, filtered and deleted jobs", async () => {
    const board = await createBoard();
    const gone = await factory.jobs.create({
      boardId: board.id,
      externalId: "gone",
      title: "Data Engineer",
    });
    const storedSales = await factory.jobs.create({
      boardId: board.id,
      externalId: "stored-sales",
      title: NON_TECH_TITLE,
    });
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [
        buildJob("a"),
        buildJob("a"),
        buildJob("b"),
        buildJob("sales", NON_TECH_TITLE),
      ],
    }));

    const result = await ingestBoard(depsFor(adapter), {
      boardId: board.id,
      runDate: RUN_DATE,
    });

    expect(result).toEqual({
      boardId: board.id,
      outcome: "refreshed",
      jobsUpserted: 2,
      jobsClosed: 1,
      jobsFiltered: 1,
      jobsDeleted: 1,
    });
    expect(adapter.calls).toBe(1);
    const stored = await testDb.query.jobs.findFirst({
      where: { id: gone.id },
    });
    expect(stored?.closedAt).toEqual(RUN_TIME);
    expect(
      await testDb.query.jobs.findFirst({ where: { id: storedSales.id } }),
    ).toBeUndefined();
    expect((await storedBoard(board.id)).lastSuccessfulFetchAt).toEqual(
      RUN_TIME,
    );
  });

  it("fetches a board once when the same board and run date are ingested twice", async () => {
    const board = await createBoard();
    const adapter = new FakeAdapter(snapshotOf("a"));
    const input = { boardId: board.id, runDate: RUN_DATE };

    const first = await ingestBoard(depsFor(adapter), input);
    const second = await ingestBoard(depsFor(adapter), input);

    expect(first.outcome).toBe("refreshed");
    expect(second).toEqual({
      boardId: board.id,
      outcome: "skipped",
      jobsUpserted: 0,
      jobsClosed: 0,
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(adapter.calls).toBe(1);
  });

  it("fetches the board once when two invocations for the same board and run date run at the same time", async () => {
    const board = await createBoard();
    const adapter = new FakeAdapter(snapshotOf("a"));
    const input = { boardId: board.id, runDate: RUN_DATE };

    const results = await Promise.all([
      ingestBoard(depsFor(adapter), input),
      ingestBoard(depsFor(adapter), input),
    ]);

    const outcomes = results.map(({ outcome }) => outcome).sort();
    expect(adapter.calls).toBe(1);
    expect(outcomes).toContain("refreshed");
    expect(["lease_lost", "skipped"]).toContain(
      results.find(({ outcome }) => outcome !== "refreshed")?.outcome,
    );
  });

  it("skips a board last fetched after London midnight on the run date even when that was the previous UTC day", async () => {
    const board = await createBoard({
      lastSuccessfulFetchAt: SUMMER_FETCH_AFTER_LONDON_MIDNIGHT,
    });
    const adapter = new FakeAdapter(snapshotOf("a"));

    const result = await ingestBoard(depsFor(adapter, SUMMER_RUN_TIME), {
      boardId: board.id,
      runDate: SUMMER_RUN_DATE,
    });

    expect(result.outcome).toBe("skipped");
    expect(adapter.calls).toBe(0);
  });

  it("skips an inactive board without calling the provider", async () => {
    const board = await createBoard({
      active: false,
      disabledReason: "Too many consecutive fetch failures",
    });
    const adapter = new FakeAdapter(snapshotOf("a"));

    const result = await ingestBoard(depsFor(adapter), {
      boardId: board.id,
      runDate: RUN_DATE,
    });

    expect(result).toEqual({
      boardId: board.id,
      outcome: "skipped",
      jobsUpserted: 0,
      jobsClosed: 0,
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(adapter.calls).toBe(0);
  });

  it("returns failed without throwing when the provider errors, records the failure and closes nothing", async () => {
    const board = await createBoard();
    const kept = await factory.jobs.create({ boardId: board.id });
    const adapter = new FakeAdapter(() => new Error(MAX_ERROR_FRAGMENT));

    const result = await ingestBoard(depsFor(adapter), {
      boardId: board.id,
      runDate: RUN_DATE,
    });

    expect(result).toEqual({
      boardId: board.id,
      outcome: "failed",
      jobsUpserted: 0,
      jobsClosed: 0,
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(await storedBoard(board.id)).toMatchObject({
      lastFetchStatus: "error",
      consecutiveFailures: 1,
      lastSuccessfulFetchAt: LAST_RUN_FETCH,
    });
    const job = await testDb.query.jobs.findFirst({ where: { id: kept.id } });
    expect(job?.closedAt).toBeNull();
  });

  it("returns failed without closing jobs when the snapshot is incomplete", async () => {
    const board = await createBoard();
    const kept = await factory.jobs.create({ boardId: board.id });
    const adapter = new FakeAdapter(() => ({
      complete: false,
      jobs: [buildJob("a")],
    }));

    const result = await ingestBoard(depsFor(adapter), {
      boardId: board.id,
      runDate: RUN_DATE,
    });

    expect(result.outcome).toBe("failed");
    const job = await testDb.query.jobs.findFirst({ where: { id: kept.id } });
    expect(job?.closedAt).toBeNull();
  });

  it("returns lease_lost without calling the provider while another worker holds the lease", async () => {
    const board = await createBoard({
      fetchLeaseToken: "22222222-2222-4222-8222-222222222222",
      fetchLeaseExpiresAt: new Date(RUN_TIME.getTime() + LEASE_MS),
    });
    const adapter = new FakeAdapter(snapshotOf("a"));

    const result = await ingestBoard(depsFor(adapter), {
      boardId: board.id,
      runDate: RUN_DATE,
    });

    expect(result.outcome).toBe("lease_lost");
    expect(adapter.calls).toBe(0);
  });

  it("throws for a board that does not exist", async () => {
    const adapter = new FakeAdapter(snapshotOf("a"));

    await expect(
      ingestBoard(depsFor(adapter), {
        boardId: UNKNOWN_BOARD_ID,
        runDate: RUN_DATE,
      }),
    ).rejects.toThrow();
    expect(adapter.calls).toBe(0);
  });

  it.each([
    ["no input", undefined],
    [
      "a board id that is not a UUID",
      { boardId: "board-1", runDate: RUN_DATE },
    ],
    [
      "a SQL injection string as the board id",
      { boardId: "'; DROP TABLE jobs;--", runDate: RUN_DATE },
    ],
    [
      "a run date that is not a calendar date",
      { boardId: UNKNOWN_BOARD_ID, runDate: "2026-02-30" },
    ],
    [
      "a run date in another format",
      { boardId: UNKNOWN_BOARD_ID, runDate: "22/12/2026" },
    ],
    ["a missing run date", { boardId: UNKNOWN_BOARD_ID }],
  ])("rejects %s before touching a provider", async (_description, input) => {
    const adapter = new FakeAdapter(snapshotOf("a"));

    await expect(ingestBoard(depsFor(adapter), input)).rejects.toThrow();

    expect(adapter.calls).toBe(0);
  });
});
