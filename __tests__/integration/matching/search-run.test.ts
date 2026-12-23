import { eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Job } from "../../../db/job-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import type { BoardSnapshot, JobApi } from "../../../lib/ats/job-api";
import type { NormalisedJob } from "../../../lib/ats/job-schema";
import {
  IdempotencyKeyConflictError,
  createSearchRun,
} from "../../../lib/matching/create-search-run";
import { executeSearchRun } from "../../../lib/matching/execute-search-run";
import type { BoardAdapters } from "../../../lib/jobs/refresh-board";
import { MAX_LIMIT } from "../../../lib/search/criteria";
import { employerBoards } from "../../../db/employer-schema";
import { captureLogs } from "../auth/capture-logs";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  CRITERIA,
  FRESHNESS_HOURS,
  MISSING_ID,
  NOW,
  createFreshBoard,
  createJob,
  createSavedSearch,
  createStaleBoard,
  findMatchesOf,
  findRun,
  findRunsOf,
  findSavedSearch,
  hoursFrom,
  insertMatch,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";

const FETCH_DELAY_MS = 20;
const SHORT_DEADLINE_MS = 50;
const LEASE_MS = 60 * 1000;
const EXCESS_JOBS = 5;
const SANITISED_ERROR_CODE = /^[a-z][a-z0-9_]*$/;
const SECRET_FRAGMENT = "postgres://secret-host";
const SLOW_FETCH_MS = 150;
const SETTLE_MS = 400;
const LEASE_EXPIRED_AFTER_MS = LEASE_MS + 1000;
const STALE_BOARD_COUNT = 3;

type RunDeps = Parameters<typeof executeSearchRun>[0];
type SavedSearchChange = Partial<typeof savedSearches.$inferInsert>;

function normalisedJob(externalId: string): NormalisedJob {
  return {
    externalSource: "ashby",
    externalId,
    title: `Backend Engineer ${externalId}`,
    seniority: "mid",
    locationText: "London, UK",
    locationScope: "unknown",
    locationPlaces: [],
    workMode: "remote",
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
  constructor(
    private readonly respond: () => Promise<BoardSnapshot> = async () => ({
      complete: true,
      jobs: [normalisedJob("a"), normalisedJob("b"), normalisedJob("c")],
    }),
  ) {}

  async fetchBoard(): Promise<BoardSnapshot> {
    this.calls += 1;
    await new Promise((resolve) => setTimeout(resolve, FETCH_DELAY_MS));
    return this.respond();
  }
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

class BlockingAdapter implements JobApi {
  readonly started = deferred<void>();
  readonly release = deferred<BoardSnapshot>();

  async fetchBoard(): Promise<BoardSnapshot> {
    this.started.resolve();
    return this.release.promise;
  }
}

class SlowFirstFetchAdapter implements JobApi {
  calls = 0;

  async fetchBoard(): Promise<BoardSnapshot> {
    this.calls += 1;
    const delay = this.calls === 1 ? SLOW_FETCH_MS : FETCH_DELAY_MS;
    await new Promise((resolve) => setTimeout(resolve, delay));
    return { complete: true, jobs: [normalisedJob(`job-${this.calls}`)] };
  }
}

function withFailingBoardClaim(db: RunDeps["db"]): RunDeps["db"] {
  const handler: ProxyHandler<RunDeps["db"]> = {
    get(target, property) {
      if (property === "update") {
        return (table: unknown) => {
          if (table === employerBoards) {
            throw new Error(`connect failed: ${SECRET_FRAGMENT}`);
          }
          return Reflect.apply(target.update, target, [table]);
        };
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  };
  return new Proxy(db, handler);
}

function adaptersFor(adapter: JobApi): BoardAdapters {
  return { greenhouse: adapter, lever: adapter, ashby: adapter };
}

function depsWith(adapter: JobApi, overrides: Partial<RunDeps> = {}): RunDeps {
  return {
    db: testDb,
    adapters: adaptersFor(adapter),
    now: () => NOW,
    freshnessHours: FRESHNESS_HOURS,
    leaseMs: LEASE_MS,
    ...overrides,
  };
}

function withFailingJobReads(db: RunDeps["db"]): RunDeps["db"] {
  const handler: ProxyHandler<RunDeps["db"]> = {
    get(target, property) {
      if (property === "query") {
        return {
          ...target.query,
          jobs: {
            findMany: () =>
              Promise.reject(new Error(`connect failed: ${SECRET_FRAGMENT}`)),
          },
        };
      }
      if (property === "transaction") {
        return (
          callback: (tx: RunDeps["db"]) => Promise<unknown>,
          config: unknown,
        ) =>
          Reflect.apply(target.transaction, target, [
            (tx: RunDeps["db"]) => callback(withFailingJobReads(tx)),
            config,
          ]);
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  };
  return new Proxy(db, handler);
}

async function createReadyJobs(jobOverrides: Partial<Job>[]) {
  const board = await createFreshBoard();
  const created = [];
  for (const overrides of jobOverrides) {
    created.push(await createJob(board.id, overrides));
  }
  return created;
}

function titled(...titles: string[]): Partial<Job>[] {
  return titles.map((title) => ({ title }));
}

async function pendingRunOf(
  overrides: Partial<Parameters<typeof insertRun>[1]> = {},
  searchOverrides: SavedSearchChange = {},
) {
  const savedSearch = await createSavedSearch(searchOverrides);
  const run = await insertRun(savedSearch.id, overrides);
  return { savedSearch, run };
}

async function changeSavedSearch(id: string, change: SavedSearchChange) {
  await testDb
    .update(savedSearches)
    .set(change)
    .where(eq(savedSearches.id, id));
}

async function expectCompleteRunHasItsMatches(runId: string) {
  const run = await findRun(runId);
  const matches = await findMatchesOf(runId);
  expect(run.status).toBe("complete");
  expect(matches.length).toBe(run.resultCount);
  expect(matches.map((match) => match.rank)).toEqual(
    matches.map((_, index) => index + 1),
  );
}

describe("search runs", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(endConnection);

  describe("creating a run", () => {
    it("snapshots the saved criteria and version and starts pending", async () => {
      const savedSearch = await createSavedSearch({ criteriaVersion: 3 });

      const run = await createSearchRun(
        testDb,
        {
          savedSearchId: savedSearch.id,
          trigger: "on_demand",
          idempotencyKey: "on-demand:first",
        },
        NOW,
      );

      expect(run).toMatchObject({
        savedSearchId: savedSearch.id,
        trigger: "on_demand",
        status: "pending",
        criteriaVersion: 3,
        criteriaSnapshot: CRITERIA,
        requestedAt: NOW,
      });
    });

    it("keeps the snapshot when the saved search is edited later", async () => {
      const savedSearch = await createSavedSearch();
      const run = await createSearchRun(
        testDb,
        {
          savedSearchId: savedSearch.id,
          trigger: "created",
          idempotencyKey: "created:first",
        },
        NOW,
      );

      await changeSavedSearch(savedSearch.id, {
        criteria: { ...CRITERIA, roles: ["data engineer"] },
        criteriaVersion: 2,
      });

      expect(await findRun(run.id)).toMatchObject({
        criteriaVersion: 1,
        criteriaSnapshot: CRITERIA,
      });
    });

    it("returns the existing run when the idempotency key is reused", async () => {
      const savedSearch = await createSavedSearch();
      const request = {
        savedSearchId: savedSearch.id,
        trigger: "on_demand" as const,
        idempotencyKey: "on-demand:repeat",
      };
      const first = await createSearchRun(testDb, request, NOW);

      const second = await createSearchRun(
        testDb,
        { ...request, trigger: "created" },
        minutesFrom(NOW, 10),
      );

      expect(second.id).toBe(first.id);
      expect(second).toMatchObject({ trigger: "on_demand", requestedAt: NOW });
      expect(await findRunsOf(savedSearch.id)).toHaveLength(1);
    });

    it("creates one run when the same key arrives twice at once", async () => {
      const savedSearch = await createSavedSearch();
      const request = {
        savedSearchId: savedSearch.id,
        trigger: "on_demand" as const,
        idempotencyKey: "on-demand:parallel",
      };

      const [first, second] = await Promise.all([
        createSearchRun(testDb, request, NOW),
        createSearchRun(testDb, request, NOW),
      ]);

      expect(second.id).toBe(first.id);
      expect(await findRunsOf(savedSearch.id)).toHaveLength(1);
    });

    it("rejects a reused idempotency key for a different saved search", async () => {
      const ownerSearch = await createSavedSearch();
      const otherSearch = await createSavedSearch();
      const key = "on-demand:shared";
      await createSearchRun(
        testDb,
        {
          savedSearchId: ownerSearch.id,
          trigger: "on_demand",
          idempotencyKey: key,
        },
        NOW,
      );

      await expect(
        createSearchRun(
          testDb,
          {
            savedSearchId: otherSearch.id,
            trigger: "on_demand",
            idempotencyKey: key,
          },
          NOW,
        ),
      ).rejects.toThrow(IdempotencyKeyConflictError);

      expect(await findRunsOf(ownerSearch.id)).toHaveLength(1);
      expect(await findRunsOf(otherSearch.id)).toEqual([]);
    });

    it("rejects a saved search that does not exist", async () => {
      await expect(
        createSearchRun(
          testDb,
          {
            savedSearchId: MISSING_ID,
            trigger: "created",
            idempotencyKey: "created:missing",
          },
          NOW,
        ),
      ).rejects.toThrow();
    });
  });

  describe("completing a run", () => {
    it("stores the ranked matches and marks the run complete", async () => {
      const [best, middle, worst] = await createReadyJobs([
        {
          title: "Backend Engineer",
          description: "Build services in TypeScript.",
        },
        { title: "Backend Engineer" },
        { title: "Pastry Chef" },
      ]);
      const { savedSearch, run } = await pendingRunOf();

      const result = await executeSearchRun(
        depsWith(new FakeAdapter()),
        run.id,
      );

      const matches = await findMatchesOf(run.id);
      expect(result).toEqual({ searchRunId: run.id, status: "complete" });
      expect(matches.map((match) => match.jobId)).toEqual([
        best.id,
        middle.id,
        worst.id,
      ]);
      expect(matches.map((match) => match.rank)).toEqual([1, 2, 3]);
      expect(matches[0].finalScore).toBeGreaterThan(matches[2].finalScore);
      expect(matches[0].reasons.join(" ")).toMatch(/backend engineer/i);
      expect(await findRun(run.id)).toMatchObject({
        status: "complete",
        candidateCount: 3,
        resultCount: 3,
        partialCoverage: false,
        scoringMethod: "rules",
        completedAt: NOW,
      });
      expect((await findRun(run.id)).scoringVersion).toBeTruthy();
      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        latestSearchRunId: run.id,
      });
    });

    it("keeps only the top 20 of the candidates", async () => {
      const candidates = Array.from(
        { length: MAX_LIMIT + EXCESS_JOBS },
        () => ({
          title: "Backend Engineer",
        }),
      );
      await createReadyJobs(candidates);
      const { run } = await pendingRunOf();

      await executeSearchRun(depsWith(new FakeAdapter()), run.id);

      expect(await findRun(run.id)).toMatchObject({
        candidateCount: MAX_LIMIT + EXCESS_JOBS,
        resultCount: MAX_LIMIT,
      });
      await expectCompleteRunHasItsMatches(run.id);
    });

    it("completes with no matches when the catalogue has no candidates", async () => {
      await createFreshBoard();
      const { run } = await pendingRunOf();

      await executeSearchRun(depsWith(new FakeAdapter()), run.id);

      expect(await findRun(run.id)).toMatchObject({
        status: "complete",
        candidateCount: 0,
        resultCount: 0,
      });
      await expectCompleteRunHasItsMatches(run.id);
    });

    it("ranks with the criteria snapshotted on the run, not the saved search", async () => {
      await createReadyJobs(titled("Backend Engineer", "Data Engineer"));
      const { savedSearch, run } = await pendingRunOf({
        criteriaSnapshot: { ...CRITERIA, roles: ["data engineer"] },
      });

      await executeSearchRun(depsWith(new FakeAdapter()), run.id);

      const [top] = await findMatchesOf(run.id);
      const topJob = await testDb.query.jobs.findFirst({
        where: { id: top.jobId },
      });
      expect(topJob?.title).toBe("Data Engineer");
      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        criteria: CRITERIA,
      });
    });

    it("refreshes a stale board before ranking", async () => {
      await createStaleBoard();
      const { run } = await pendingRunOf();
      const adapter = new FakeAdapter();

      await executeSearchRun(depsWith(adapter), run.id);

      expect(adapter.calls).toBe(1);
      expect(await findRun(run.id)).toMatchObject({
        status: "complete",
        resultCount: 3,
        partialCoverage: false,
      });
    });

    it("does not fetch a stale board when board refreshing is turned off, and reports partial coverage", async () => {
      const board = await createStaleBoard();
      await createJob(board.id);
      const { run } = await pendingRunOf();
      const adapter = new FakeAdapter();

      await executeSearchRun(
        depsWith(adapter, { refreshBoards: false }),
        run.id,
      );

      expect(adapter.calls).toBe(0);
      expect(await findRun(run.id)).toMatchObject({
        status: "complete",
        resultCount: 1,
        partialCoverage: true,
      });
    });

    it("reports partial coverage when a board could not be refreshed", async () => {
      const board = await createStaleBoard();
      await createJob(board.id);
      const { run } = await pendingRunOf();
      const adapter = new FakeAdapter(() =>
        Promise.reject(new Error("provider down")),
      );

      await executeSearchRun(depsWith(adapter), run.id);

      expect(await findRun(run.id)).toMatchObject({
        status: "complete",
        resultCount: 1,
        partialCoverage: true,
      });
    });

    it("does not start fetching more boards after the deadline has passed", async () => {
      for (let count = 0; count < STALE_BOARD_COUNT; count += 1) {
        await createStaleBoard();
      }
      const { run } = await pendingRunOf();
      const adapter = new SlowFirstFetchAdapter();

      const result = await executeSearchRun(
        depsWith(adapter, { deadlineMs: SHORT_DEADLINE_MS }),
        run.id,
      );
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

      expect(result.status).toBe("complete");
      expect(await findRun(run.id)).toMatchObject({ partialCoverage: true });
      expect(adapter.calls).toBe(1);
    });

    it("completes and logs one refresh_failed event when the refresh itself fails", async () => {
      const readLogs = captureLogs();
      await createStaleBoard();
      const { run } = await pendingRunOf();

      const result = await executeSearchRun(
        depsWith(new FakeAdapter(), { db: withFailingBoardClaim(testDb) }),
        run.id,
      );

      const logs = readLogs();
      expect(result.status).toBe("complete");
      expect(logs.match(/"event":"refresh_failed"/g)).toHaveLength(1);
      expect(logs.match(/"event"/g)).toHaveLength(1);
      expect(logs).not.toContain(SECRET_FRAGMENT);
      expect(logs).not.toContain("connect failed");
      expect(logs).not.toContain("backend engineer");
    });

    it("reports partial coverage when the search deadline passes first", async () => {
      const board = await createStaleBoard();
      await createJob(board.id);
      const { run } = await pendingRunOf();
      const adapter = new FakeAdapter(
        () => new Promise<BoardSnapshot>(() => {}),
      );

      await executeSearchRun(
        depsWith(adapter, { deadlineMs: SHORT_DEADLINE_MS }),
        run.id,
      );

      expect(await findRun(run.id)).toMatchObject({
        status: "complete",
        resultCount: 1,
        partialCoverage: true,
      });
    });
  });

  describe("claiming a run", () => {
    it("completes a run once when two workers execute it together", async () => {
      await createStaleBoard();
      const { run } = await pendingRunOf();
      const adapter = new FakeAdapter();
      const deps = depsWith(adapter);

      const results = await Promise.all([
        executeSearchRun(deps, run.id),
        executeSearchRun(deps, run.id),
      ]);

      expect(results.map((result) => result.searchRunId)).toEqual([
        run.id,
        run.id,
      ]);
      expect(results.map((result) => result.status)).toContain("complete");
      expect(adapter.calls).toBe(1);
      await expectCompleteRunHasItsMatches(run.id);
      expect(await findMatchesOf(run.id)).toHaveLength(3);
    });

    it("leaves a completed run untouched when it is executed again", async () => {
      await createReadyJobs(titled("Backend Engineer"));
      const { run } = await pendingRunOf();
      await executeSearchRun(depsWith(new FakeAdapter()), run.id);
      const before = await findRun(run.id);

      const result = await executeSearchRun(
        depsWith(new FakeAdapter(), { now: () => minutesFrom(NOW, 30) }),
        run.id,
      );

      expect(result).toEqual({ searchRunId: run.id, status: "complete" });
      expect(await findRun(run.id)).toEqual(before);
      expect(await findMatchesOf(run.id)).toHaveLength(1);
    });

    it("does not take a running run whose lease is still valid", async () => {
      await createReadyJobs(titled("Backend Engineer"));
      const { run } = await pendingRunOf({
        status: "running",
        startedAt: NOW,
        leaseExpiresAt: minutesFrom(NOW, 1),
      });

      const result = await executeSearchRun(
        depsWith(new FakeAdapter()),
        run.id,
      );

      expect(result).toEqual({ searchRunId: run.id, status: "running" });
      expect(await findRun(run.id)).toMatchObject({ status: "running" });
      expect(await findMatchesOf(run.id)).toEqual([]);
    });

    it("ignores a worker that lost its lease and finishes after another completed the run", async () => {
      const board = await createStaleBoard();
      await createJob(board.id);
      const { savedSearch, run } = await pendingRunOf();
      const slowWorker = new BlockingAdapter();
      const slowResult = executeSearchRun(depsWith(slowWorker), run.id);
      await slowWorker.started.promise;

      const takeover = await executeSearchRun(
        depsWith(new FakeAdapter(), {
          now: () => new Date(NOW.getTime() + LEASE_EXPIRED_AFTER_MS),
        }),
        run.id,
      );
      const completedRun = await findRun(run.id);
      const matches = await findMatchesOf(run.id);
      const pointer = await findSavedSearch(savedSearch.id);
      slowWorker.release.resolve({ complete: false, jobs: [] });
      const lateResult = await slowResult;

      expect(takeover.status).toBe("complete");
      expect(matches).toHaveLength(1);
      expect(lateResult).toEqual({ searchRunId: run.id, status: "complete" });
      expect(await findRun(run.id)).toEqual(completedRun);
      expect(await findMatchesOf(run.id)).toEqual(matches);
      expect(await findSavedSearch(savedSearch.id)).toEqual(pointer);
      expect(pointer.latestSearchRunId).toBe(run.id);
    });

    it("takes over a running run whose lease has expired", async () => {
      await createReadyJobs(titled("Backend Engineer"));
      const { run } = await pendingRunOf({
        status: "running",
        startedAt: hoursFrom(NOW, -1),
        leaseExpiresAt: minutesFrom(NOW, -1),
      });

      const result = await executeSearchRun(
        depsWith(new FakeAdapter()),
        run.id,
      );

      expect(result.status).toBe("complete");
      await expectCompleteRunHasItsMatches(run.id);
    });
  });

  describe("a search changed while its run is in progress", () => {
    it.each([
      ["paused", { status: "paused" } satisfies SavedSearchChange],
      ["edited", { criteriaVersion: 2 } satisfies SavedSearchChange],
    ])(
      "supersedes the run when the search is %s during the run",
      async (_description, change) => {
        await createStaleBoard();
        const { savedSearch, run } = await pendingRunOf();
        const adapter = new FakeAdapter(async () => {
          await changeSavedSearch(savedSearch.id, change);
          return { complete: true, jobs: [normalisedJob("a")] };
        });

        const result = await executeSearchRun(depsWith(adapter), run.id);

        expect(result).toEqual({ searchRunId: run.id, status: "superseded" });
        expect(await findRun(run.id)).toMatchObject({ status: "superseded" });
        expect(await findMatchesOf(run.id)).toEqual([]);
        expect(await findSavedSearch(savedSearch.id)).toMatchObject({
          latestSearchRunId: null,
        });
      },
    );

    it("supersedes a run created for an older version of the criteria", async () => {
      await createReadyJobs(titled("Backend Engineer"));
      const { savedSearch, run } = await pendingRunOf(
        { criteriaVersion: 1 },
        { criteriaVersion: 2 },
      );

      const result = await executeSearchRun(
        depsWith(new FakeAdapter()),
        run.id,
      );

      expect(result.status).toBe("superseded");
      expect(await findMatchesOf(run.id)).toEqual([]);
      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        latestSearchRunId: null,
      });
    });

    it("supersedes the run when the search is archived", async () => {
      await createReadyJobs(titled("Backend Engineer"));
      const { run } = await pendingRunOf({}, { status: "archived" });

      const result = await executeSearchRun(
        depsWith(new FakeAdapter()),
        run.id,
      );

      expect(result.status).toBe("superseded");
      expect(await findMatchesOf(run.id)).toEqual([]);
    });
  });

  describe("the latest run pointer", () => {
    async function twoRunsOfOneSearch() {
      await createReadyJobs(titled("Backend Engineer"));
      const savedSearch = await createSavedSearch();
      const olderRun = await insertRun(savedSearch.id, {
        requestedAt: hoursFrom(NOW, -2),
      });
      const newerRun = await insertRun(savedSearch.id, { requestedAt: NOW });
      return { savedSearch, olderRun, newerRun };
    }

    it("stays on the newer run when an older run finishes afterwards", async () => {
      const { savedSearch, olderRun, newerRun } = await twoRunsOfOneSearch();
      const deps = depsWith(new FakeAdapter());

      await executeSearchRun(deps, newerRun.id);
      await executeSearchRun(deps, olderRun.id);

      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        latestSearchRunId: newerRun.id,
      });
      await expectCompleteRunHasItsMatches(olderRun.id);
      await expectCompleteRunHasItsMatches(newerRun.id);
    });

    it("moves to the newer run when it finishes after an older one", async () => {
      const { savedSearch, olderRun, newerRun } = await twoRunsOfOneSearch();
      const deps = depsWith(new FakeAdapter());

      await executeSearchRun(deps, olderRun.id);
      await executeSearchRun(deps, newerRun.id);

      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        latestSearchRunId: newerRun.id,
      });
    });

    it("stays on the newer run when both runs finish at the same time", async () => {
      const { savedSearch, olderRun, newerRun } = await twoRunsOfOneSearch();
      const deps = depsWith(new FakeAdapter());

      await Promise.all([
        executeSearchRun(deps, olderRun.id),
        executeSearchRun(deps, newerRun.id),
      ]);

      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        latestSearchRunId: newerRun.id,
      });
    });
  });

  describe("a failing run", () => {
    it("marks the run failed with a sanitised code and saves nothing", async () => {
      await createReadyJobs(titled("Backend Engineer"));
      const { savedSearch, run } = await pendingRunOf();
      const failing = depsWith(new FakeAdapter(), {
        db: withFailingJobReads(testDb),
      });

      const result = await executeSearchRun(failing, run.id);

      const stored = await findRun(run.id);
      expect(result).toEqual({ searchRunId: run.id, status: "failed" });
      expect(stored.status).toBe("failed");
      expect(stored.errorCode).toMatch(SANITISED_ERROR_CODE);
      expect(stored.errorCode).not.toContain(SECRET_FRAGMENT);
      expect(await findMatchesOf(run.id)).toEqual([]);
      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        latestSearchRunId: null,
      });
    });

    it("leaves earlier completed runs and their matches as they were", async () => {
      const [job] = await createReadyJobs(titled("Backend Engineer"));
      const savedSearch = await createSavedSearch();
      const earlier = await insertRun(savedSearch.id, {
        status: "complete",
        requestedAt: hoursFrom(NOW, -2),
        completedAt: hoursFrom(NOW, -2),
        resultCount: 1,
        candidateCount: 1,
        scoringMethod: "rules",
        scoringVersion: "1",
      });
      await insertMatch(earlier.id, job.id);
      await changeSavedSearch(savedSearch.id, {
        latestSearchRunId: earlier.id,
      });
      const later = await insertRun(savedSearch.id);
      const earlierBefore = await findRun(earlier.id);
      const matchesBefore = await findMatchesOf(earlier.id);

      await executeSearchRun(
        depsWith(new FakeAdapter(), { db: withFailingJobReads(testDb) }),
        later.id,
      );

      expect(await findRun(earlier.id)).toEqual(earlierBefore);
      expect(await findMatchesOf(earlier.id)).toEqual(matchesBefore);
      expect(await findSavedSearch(savedSearch.id)).toMatchObject({
        latestSearchRunId: earlier.id,
      });
    });
  });
});
