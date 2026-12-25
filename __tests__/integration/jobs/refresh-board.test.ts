import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { EmployerBoard } from "../../../db/employer-schema";
import type { BoardSnapshot, JobApi } from "../../../lib/ats/job-api";
import type { NormalisedJob } from "../../../lib/ats/job-schema";
import {
  buildJobEmbeddingText,
  hashEmbeddingText,
} from "../../../lib/embeddings/embedding-text";
import {
  claimStaleBoards,
  refreshBoard,
  refreshStaleBoards,
  type BoardAdapters,
  type RefreshOptions,
} from "../../../lib/jobs/refresh-board";
import { listJobsNeedingEmbeddings } from "../../../lib/embeddings/list-jobs-needing-embeddings";
import { accountFactories } from "../db/account-factories";
import {
  createDigestSearch,
  createDigestUser,
  recordApplication,
  recordNotification,
} from "../db/digest-fixtures";
import { testFactories } from "../db/factories";
import { insertMatch, insertRun } from "../db/search-run-fixtures";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const factory = testFactories(testDb);

const HOUR_MS = 60 * 60 * 1000;
const NOW = new Date("2026-12-06T12:00:00.000Z");
const FRESHNESS_HOURS = 24;
const MAX_CONSECUTIVE_FAILURES = 5;
const UNKNOWN_TOKEN = "11111111-1111-4111-8111-111111111111";
const NON_TECH_TITLE = "Account Executive";
const DIGEST_DATE = "2026-12-05";
const EMBEDDING_LIST_LIMIT = 100;

function hoursFrom(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * HOUR_MS);
}

function optionsAt(now: Date): RefreshOptions {
  return { now, freshnessHours: FRESHNESS_HOURS };
}

function buildJob(
  externalId: string,
  overrides: Partial<NormalisedJob> = {},
): NormalisedJob {
  return {
    externalSource: "ashby",
    externalId,
    title: `Backend Engineer ${externalId}`,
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
    ...overrides,
  };
}

class FakeAdapter implements JobApi {
  calls = 0;
  constructor(private snapshot: () => BoardSnapshot | Error) {}

  async fetchBoard(): Promise<BoardSnapshot> {
    this.calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    const result = this.snapshot();
    if (result instanceof Error) throw result;
    return result;
  }
}

function adaptersFor(adapter: JobApi): BoardAdapters {
  return { greenhouse: adapter, lever: adapter, ashby: adapter };
}

function completeSnapshot(...ids: string[]) {
  return () => ({ complete: true, jobs: ids.map((id) => buildJob(id)) });
}

async function staleBoard(
  overrides: Partial<EmployerBoard> = {},
): Promise<EmployerBoard> {
  const created = await factory.employerBoards.create({
    lastSuccessfulFetchAt: hoursFrom(NOW, -(FRESHNESS_HOURS + 1)),
    ...overrides,
  });
  const saved = await boardById(created.id ?? "");
  if (!saved) throw new Error("Board was not created");
  return saved;
}

async function refreshAt(now: Date, adapter: JobApi) {
  return refreshStaleBoards(testDb, adaptersFor(adapter), optionsAt(now));
}

async function allJobs() {
  return testDb.query.jobs.findMany({ orderBy: { externalId: "asc" } });
}

function largeDescription(seed: string): string {
  let text = "";
  for (let block = 0; block < 400; block += 1) {
    text += createHash("sha256").update(`${seed}-${block}`).digest("hex");
  }
  return text;
}

async function descriptionStorageId(): Promise<number | null> {
  const result = await testDb.execute<{ id: number | null }>(
    sql`SELECT pg_column_toast_chunk_id(description)::int AS id FROM jobs`,
  );
  return result.rows[0].id;
}

async function boardById(id: string) {
  return testDb.query.employerBoards.findFirst({ where: { id } });
}

describe("board refresh", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("never fetches a fresh board", async () => {
    await factory.employerBoards.create({
      lastSuccessfulFetchAt: hoursFrom(NOW, -(FRESHNESS_HOURS - 1)),
    });
    const adapter = new FakeAdapter(completeSnapshot("a"));

    await refreshAt(NOW, adapter);

    expect(adapter.calls).toBe(0);
  });

  it("fetches a board that has never been fetched", async () => {
    await factory.employerBoards.create();
    const adapter = new FakeAdapter(completeSnapshot("a"));

    await refreshAt(NOW, adapter);

    expect(adapter.calls).toBe(1);
  });

  it("fetches a stale board once when two refreshes run together", async () => {
    await staleBoard();
    const adapter = new FakeAdapter(completeSnapshot("a"));

    await Promise.all([refreshAt(NOW, adapter), refreshAt(NOW, adapter)]);

    expect(adapter.calls).toBe(1);
    expect(await allJobs()).toHaveLength(1);
  });

  it("records a successful fetch and clears the lease", async () => {
    const board = await staleBoard({ consecutiveFailures: 2 });

    await refreshAt(NOW, new FakeAdapter(completeSnapshot("a")));

    const saved = await boardById(board.id);
    expect(saved).toMatchObject({
      lastFetchStatus: "ok",
      lastFetchError: null,
      consecutiveFailures: 0,
      fetchLeaseToken: null,
      fetchLeaseExpiresAt: null,
    });
    expect(saved?.lastSuccessfulFetchAt).toEqual(NOW);
  });

  it("creates no duplicate jobs when a board is fetched again", async () => {
    await staleBoard();
    const adapter = new FakeAdapter(completeSnapshot("a", "b"));

    await refreshAt(NOW, adapter);
    await refreshAt(hoursFrom(NOW, 25), adapter);

    expect(adapter.calls).toBe(2);
    expect(await allJobs()).toHaveLength(2);
  });

  it("closes removed jobs without deleting them", async () => {
    await staleBoard();
    let ids = ["a", "b"];
    const adapter = new FakeAdapter(() => completeSnapshot(...ids)());

    await refreshAt(NOW, adapter);
    ids = ["a"];
    const later = hoursFrom(NOW, 25);
    await refreshAt(later, adapter);

    const [kept, removed] = await allJobs();
    expect(kept.closedAt).toBeNull();
    expect(removed.closedAt).toEqual(later);
  });

  it("reopens a job that reappears and moves its content change time", async () => {
    await staleBoard();
    let ids = ["a"];
    const adapter = new FakeAdapter(() => completeSnapshot(...ids)());

    await refreshAt(NOW, adapter);
    ids = ["b"];
    await refreshAt(hoursFrom(NOW, 25), adapter);
    ids = ["a"];
    const reopenedAt = hoursFrom(NOW, 50);
    await refreshAt(reopenedAt, adapter);

    const [reopened] = await allJobs();
    expect(reopened.closedAt).toBeNull();
    expect(reopened.contentChangedAt).toEqual(reopenedAt);
  });

  it("reopens a job under the replacement board when a retired board's posting ID reappears", async () => {
    const retired = await staleBoard({
      active: false,
      disabledReason: "retired",
    });
    const replacement = await staleBoard({ employerId: retired.employerId });
    const historicalJob = await factory.jobs.create({
      boardId: retired.id,
      externalId: "reused-posting",
      closedAt: hoursFrom(NOW, -24),
    });
    const updatedJob = buildJob("reused-posting", {
      applyUrl: "https://jobs.ashbyhq.com/new-board/reused-posting",
      title: "Senior Backend Engineer",
    });
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [updatedJob],
    }));

    await refreshAt(NOW, adapter);

    expect(await allJobs()).toMatchObject([
      {
        id: historicalJob.id,
        boardId: replacement.id,
        externalId: historicalJob.externalId,
        applyUrl: updatedJob.applyUrl,
        title: updatedJob.title,
        closedAt: null,
      },
    ]);
  });

  it("keeps the content change time while content is unchanged", async () => {
    await staleBoard();
    const adapter = new FakeAdapter(completeSnapshot("a"));

    await refreshAt(NOW, adapter);
    const [first] = await allJobs();
    await refreshAt(hoursFrom(NOW, 25), adapter);
    const [second] = await allJobs();

    expect(second.contentHash).toBe(first.contentHash);
    expect(second.contentChangedAt).toEqual(NOW);
    expect(second.lastSeenAt).toEqual(hoursFrom(NOW, 25));
  });

  it("moves the content change time when the content changes", async () => {
    await staleBoard();
    let title = "Backend Engineer";
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [buildJob("a", { title })],
    }));

    await refreshAt(NOW, adapter);
    const [first] = await allJobs();
    title = "Senior Backend Engineer";
    const changedAt = hoursFrom(NOW, 25);
    await refreshAt(changedAt, adapter);
    const [second] = await allJobs();

    expect(second.contentHash).not.toBe(first.contentHash);
    expect(second.contentChangedAt).toEqual(changedAt);
    expect(second.seniority).toBe("senior");
  });

  it("stores the embedding input hash of the job's title, location and description", async () => {
    await staleBoard();
    const job = buildJob("a", { description: "Build things with Go." });
    const adapter = new FakeAdapter(() => ({ complete: true, jobs: [job] }));

    await refreshAt(NOW, adapter);

    const [stored] = await allJobs();
    expect(stored.embeddingInputHash).toBe(
      hashEmbeddingText(buildJobEmbeddingText(job)),
    );
    expect(stored.embeddingInputHash).not.toBe(stored.contentHash);
  });

  it("keeps the embedding input hash when only the salary or work mode changes", async () => {
    await staleBoard();
    let change: Partial<NormalisedJob> = {};
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [buildJob("a", change)],
    }));

    await refreshAt(NOW, adapter);
    const [first] = await allJobs();
    change = {
      salaryMin: 60000,
      salaryMax: 80000,
      salaryCurrency: "GBP",
      salaryPeriod: "year",
      workMode: "remote",
    };
    await refreshAt(hoursFrom(NOW, 25), adapter);
    const [second] = await allJobs();

    expect(second.salaryMin).toBe(60000);
    expect(second.contentHash).not.toBe(first.contentHash);
    expect(second.embeddingInputHash).toBe(first.embeddingInputHash);
  });

  it.each([
    ["title", { title: "Staff Backend Engineer" }],
    ["location", { locationText: "Leeds, UK" }],
    ["description", { description: "Build different things." }],
  ])(
    "updates the embedding input hash when the %s changes",
    async (_field, change) => {
      await staleBoard();
      let overrides: Partial<NormalisedJob> = {};
      const adapter = new FakeAdapter(() => ({
        complete: true,
        jobs: [buildJob("a", overrides)],
      }));

      await refreshAt(NOW, adapter);
      const [first] = await allJobs();
      overrides = change;
      await refreshAt(hoursFrom(NOW, 25), adapter);
      const [second] = await allJobs();

      expect(second.embeddingInputHash).not.toBe(first.embeddingInputHash);
      expect(second.embeddingInputHash).toBe(
        hashEmbeddingText(buildJobEmbeddingText(buildJob("a", change))),
      );
    },
  );

  it("does not rewrite an unchanged description when a job is seen again", async () => {
    await staleBoard();
    const description = largeDescription("stable");
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [buildJob("a", { description })],
    }));

    await refreshAt(NOW, adapter);
    const storedBefore = await descriptionStorageId();
    await refreshAt(hoursFrom(NOW, 25), adapter);

    expect(storedBefore).not.toBeNull();
    expect(await descriptionStorageId()).toBe(storedBefore);
  });

  it("stores a changed description", async () => {
    await staleBoard();
    let description = largeDescription("first");
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [buildJob("a", { description })],
    }));

    await refreshAt(NOW, adapter);
    description = largeDescription("second");
    await refreshAt(hoursFrom(NOW, 25), adapter);

    const [job] = await allJobs();
    expect(job.description).toBe(description);
  });

  it("classifies location and seniority on ingestion", async () => {
    await staleBoard();
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [
        buildJob("a", {
          title: "Junior Developer",
          locationText: "Manchester",
        }),
      ],
    }));

    await refreshAt(NOW, adapter);

    const [job] = await allJobs();
    expect(job).toMatchObject({
      seniority: "junior",
      locationScope: "uk",
      locationPlaces: ["Manchester"],
    });
  });

  it("classifies a job from its location hints when its text says nothing", async () => {
    await staleBoard();
    const adapter = new FakeAdapter(() => ({
      complete: true,
      jobs: [
        buildJob("a", {
          locationText: "N/A",
          locationHints: ["United Kingdom"],
        }),
      ],
    }));

    await refreshAt(NOW, adapter);

    const [job] = await allJobs();
    expect(job).toMatchObject({ locationText: "N/A", locationScope: "uk" });
  });

  it("closes nothing, including a stored non-tech job, and records a failure for an incomplete snapshot", async () => {
    const board = await staleBoard();
    const job = await factory.jobs.create({
      boardId: board.id,
      title: NON_TECH_TITLE,
    });
    const adapter = new FakeAdapter(() => ({
      complete: false,
      jobs: [buildJob("other")],
    }));

    await refreshAt(NOW, adapter);

    const rows = await allJobs();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: job.id, closedAt: null });
    expect(await boardById(board.id)).toMatchObject({
      lastFetchStatus: "error",
      consecutiveFailures: 1,
      fetchLeaseToken: null,
    });
  });

  it("records a failure when the adapter throws and keeps existing jobs", async () => {
    const board = await staleBoard();
    await factory.jobs.create({ boardId: board.id });
    const adapter = new FakeAdapter(() => new Error("timeout"));

    await refreshAt(NOW, adapter);

    expect(await allJobs()).toHaveLength(1);
    const saved = await boardById(board.id);
    expect(saved).toMatchObject({
      lastFetchStatus: "error",
      lastFetchError: "timeout",
      consecutiveFailures: 1,
      fetchLeaseToken: null,
    });
    expect(saved?.lastSuccessfulFetchAt).toEqual(board.lastSuccessfulFetchAt);
  });

  it("disables a board after five consecutive failures", async () => {
    const board = await staleBoard({
      consecutiveFailures: MAX_CONSECUTIVE_FAILURES - 1,
    });

    await refreshAt(NOW, new FakeAdapter(() => new Error("not found")));

    expect(await boardById(board.id)).toMatchObject({
      active: false,
      consecutiveFailures: MAX_CONSECUTIVE_FAILURES,
    });
  });

  it("never fetches an inactive board", async () => {
    await staleBoard({ active: false });
    const adapter = new FakeAdapter(completeSnapshot("a"));

    await refreshAt(NOW, adapter);

    expect(adapter.calls).toBe(0);
  });

  it("rejects a commit with a stale lease token", async () => {
    await staleBoard();
    const [claimed] = await claimStaleBoards(testDb, optionsAt(NOW));
    const adapter = new FakeAdapter(completeSnapshot("a"));

    const result = await refreshBoard(
      testDb,
      adaptersFor(adapter),
      { ...claimed, fetchLeaseToken: UNKNOWN_TOKEN },
      NOW,
    );

    expect(result).toBe("lease_lost");
    expect(await allJobs()).toHaveLength(0);
    const saved = await testDb.query.employerBoards.findFirst({
      where: { id: claimed.id },
    });
    expect(saved?.fetchLeaseToken).toBe(claimed.fetchLeaseToken);
  });

  it("does not claim a board while its lease is held", async () => {
    await staleBoard({ fetchLeaseExpiresAt: hoursFrom(NOW, 1) });

    expect(await claimStaleBoards(testDb, optionsAt(NOW))).toHaveLength(0);
  });

  it("reclaims a board whose lease has expired", async () => {
    const board = await staleBoard({
      fetchLeaseExpiresAt: new Date(NOW.getTime() - 1),
      fetchLeaseToken: UNKNOWN_TOKEN,
    });

    const claimed = await claimStaleBoards(testDb, optionsAt(NOW));

    expect(claimed).toHaveLength(1);
    expect(claimed[0].id).toBe(board.id);
    expect(claimed[0].fetchLeaseToken).not.toBe(UNKNOWN_TOKEN);
  });

  describe("keeping only tech jobs", () => {
    beforeEach(async () => {
      await emptyAuthTables();
      accountFactories.resetSequence();
    });

    async function refreshOutcomeOf(boardId: string, adapter: JobApi) {
      const outcomes = await refreshAt(NOW, adapter);
      return outcomes.get(boardId);
    }

    async function storedNonTechJob(boardId: string) {
      const created = await factory.jobs.create({
        boardId,
        externalId: "stored-sales",
        title: NON_TECH_TITLE,
      });
      if (!created.id) throw new Error("Job was not created");
      return { ...created, id: created.id };
    }

    it("stores only the tech jobs of a complete snapshot and counts the rest as filtered", async () => {
      const board = await staleBoard();
      const adapter = new FakeAdapter(() => ({
        complete: true,
        jobs: [
          buildJob("a", { title: "Software Engineer" }),
          buildJob("b", { title: NON_TECH_TITLE }),
        ],
      }));

      const outcome = await refreshOutcomeOf(board.id, adapter);

      expect(outcome).toEqual({
        result: "refreshed",
        jobsUpserted: 1,
        jobsClosed: 0,
        jobsFiltered: 1,
        jobsDeleted: 0,
      });
      const stored = await allJobs();
      expect(stored.map(({ title }) => title)).toEqual(["Software Engineer"]);
    });

    it("deletes a stored non-tech job that nothing references, even while the source still lists it", async () => {
      const board = await staleBoard();
      const sales = await storedNonTechJob(board.id);
      const adapter = new FakeAdapter(() => ({
        complete: true,
        jobs: [
          buildJob("a"),
          buildJob(sales.externalId, { title: NON_TECH_TITLE }),
        ],
      }));

      const outcome = await refreshOutcomeOf(board.id, adapter);

      expect(outcome).toMatchObject({
        jobsUpserted: 1,
        jobsClosed: 0,
        jobsFiltered: 1,
        jobsDeleted: 1,
      });
      const stored = await allJobs();
      expect(stored.map(({ externalId }) => externalId)).toEqual(["a"]);
    });

    it.each([
      [
        "an application",
        async (jobId: string) => {
          const search = await createDigestSearch();
          await recordApplication(search.userId, jobId);
        },
      ],
      [
        "a job match",
        async (jobId: string) => {
          const search = await createDigestSearch();
          const run = await insertRun(search.id);
          await insertMatch(run.id, jobId);
        },
      ],
      [
        "a notification",
        async (jobId: string) => {
          const user = await createDigestUser();
          await recordNotification(user.id, DIGEST_DATE, [jobId]);
        },
      ],
    ])(
      "closes and keeps a stored non-tech job referenced by %s",
      async (_reference, reference) => {
        const board = await staleBoard();
        const sales = await storedNonTechJob(board.id);
        await reference(sales.id);

        const outcome = await refreshOutcomeOf(
          board.id,
          new FakeAdapter(completeSnapshot("a")),
        );

        expect(outcome).toMatchObject({ jobsClosed: 1, jobsDeleted: 0 });
        const kept = await testDb.query.jobs.findFirst({
          where: { id: sales.id },
        });
        expect(kept?.closedAt).toEqual(NOW);
      },
    );

    it("offers only tech jobs for embedding after a refresh", async () => {
      const board = await staleBoard();
      await storedNonTechJob(board.id);
      const adapter = new FakeAdapter(() => ({
        complete: true,
        jobs: [
          buildJob("a", { title: "Data Engineer" }),
          buildJob("b", { title: "Office Manager" }),
        ],
      }));

      await refreshAt(NOW, adapter);

      const pending = await listJobsNeedingEmbeddings(
        { db: testDb, now: NOW },
        EMBEDDING_LIST_LIMIT,
      );
      const [engineer] = await testDb.query.jobs.findMany({
        where: { externalId: "a" },
      });
      expect(pending).toEqual([engineer.id]);
    });
  });
});
