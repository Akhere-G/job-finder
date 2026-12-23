import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DAILY_JOB_LIMIT,
} from "../../../lib/config/parse-config";
import { EmbeddingProviderError } from "../../../lib/embeddings/embedding-provider-error";
import {
  embedJobs,
  listEmbeddingBatches,
} from "../../../lib/workflow/embedding-tasks";
import { emptyTables, endConnection, testDb } from "../db";
import {
  EMBEDDED_BEFORE,
  FakeEmbedder,
  insertEmbeddedJobs,
  jobFactories,
  NOW,
  textOf,
  validEmbeddingOf,
  vectorFor,
} from "../embeddings/embedding-test-helpers";

const factory = jobFactories();

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PENDING_JOBS_COUNT = 120;
const ALLOWANCE_LEFT = 60;
const FIRST_MILLISECOND_OF_NOW_DAY = new Date("2026-12-22T00:00:00.000Z");
const JOB_TEXT = {
  title: "Backend Engineer",
  locationText: "London, UK",
  description: "Build APIs.",
};

function deps() {
  return { db: testDb, now: () => NOW };
}

function embedDeps(embedder: FakeEmbedder) {
  return { db: testDb, embedder, now: () => NOW };
}

function unknownJobIds(count: number): string[] {
  const ids: string[] = [];
  for (let index = 1; index <= count; index += 1) {
    ids.push(`00000000-0000-4000-9000-${String(index).padStart(12, "0")}`);
  }
  return ids;
}

async function createPendingJobs(boardId: string, count: number) {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const job = await factory.jobs.create({ boardId });
    ids.push(job.id);
  }
  return ids;
}

async function storedJob(id: string) {
  const job = await testDb.query.jobs.findFirst({ where: { id } });
  if (!job) throw new Error("Job not found");
  return job;
}

describe("embedding tasks", () => {
  beforeEach(async () => {
    await emptyTables();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(endConnection);

  describe("listEmbeddingBatches", () => {
    it("returns only the IDs of open jobs that need embedding, in batches of at most 50", async () => {
      const closed = await factory.jobs.create({ closedAt: EMBEDDED_BEFORE });
      const alreadyEmbedded = await factory.jobs.create({
        boardId: closed.boardId,
        ...validEmbeddingOf({ embeddingInputHash: "d".repeat(64) }),
        embeddingInputHash: "d".repeat(64),
      });
      const pending = await createPendingJobs(
        closed.boardId,
        PENDING_JOBS_COUNT,
      );

      const { batches } = await listEmbeddingBatches(deps());

      expect(batches.map((batch) => batch.length)).toEqual([
        EMBEDDING_BATCH_SIZE,
        EMBEDDING_BATCH_SIZE,
        PENDING_JOBS_COUNT - 2 * EMBEDDING_BATCH_SIZE,
      ]);
      expect(batches.flat()).toEqual(pending);
      expect(batches.flat()).not.toContain(closed.id);
      expect(batches.flat()).not.toContain(alreadyEmbedded.id);
      for (const id of batches.flat()) expect(id).toMatch(UUID_PATTERN);
    });

    it("lists only what is left of the daily maximum after jobs embedded today", async () => {
      const template = await factory.jobs.create({ closedAt: EMBEDDED_BEFORE });
      await insertEmbeddedJobs(
        template.id,
        EMBEDDING_DAILY_JOB_LIMIT - ALLOWANCE_LEFT,
        FIRST_MILLISECOND_OF_NOW_DAY,
        "today-",
      );
      const pending = await createPendingJobs(
        template.boardId,
        PENDING_JOBS_COUNT,
      );

      const { batches } = await listEmbeddingBatches(deps());

      expect(batches.flat()).toEqual(pending.slice(0, ALLOWANCE_LEFT));
      expect(batches.map((batch) => batch.length)).toEqual([
        EMBEDDING_BATCH_SIZE,
        ALLOWANCE_LEFT - EMBEDDING_BATCH_SIZE,
      ]);
    });

    it("returns no batches when nothing needs embedding", async () => {
      await factory.jobs.create({ closedAt: EMBEDDED_BEFORE });

      expect(await listEmbeddingBatches(deps())).toEqual({ batches: [] });
    });
  });

  describe("embedJobs", () => {
    it("embeds the jobs and returns only counts", async () => {
      const first = await factory.jobs.create(JOB_TEXT);
      const closed = await factory.jobs.create({
        boardId: first.boardId,
        closedAt: EMBEDDED_BEFORE,
      });
      const embedder = new FakeEmbedder();

      const result = await embedJobs(embedDeps(embedder), {
        jobIds: [first.id, closed.id],
      });

      expect(result).toEqual({ embedded: 1, skipped: 1 });
      expect((await storedJob(first.id)).embedding).toEqual(
        vectorFor(textOf(JOB_TEXT)),
      );
      expect((await storedJob(closed.id)).embedding).toBeNull();
    });

    it("accepts exactly 50 job IDs", async () => {
      const embedder = new FakeEmbedder();

      const result = await embedJobs(embedDeps(embedder), {
        jobIds: unknownJobIds(EMBEDDING_BATCH_SIZE),
      });

      expect(result).toEqual({ embedded: 0, skipped: EMBEDDING_BATCH_SIZE });
    });

    it.each([
      ["no input", undefined],
      ["no job IDs", { jobIds: [] }],
      ["51 job IDs", { jobIds: unknownJobIds(EMBEDDING_BATCH_SIZE + 1) }],
      ["a job ID that is not a UUID", { jobIds: ["job-1"] }],
      [
        "a SQL injection string as a job ID",
        { jobIds: ["'; DROP TABLE jobs;--"] },
      ],
      ["job IDs that are not a list", { jobIds: unknownJobIds(1)[0] }],
    ])(
      "rejects %s without calling the provider",
      async (_description, input) => {
        const embedder = new FakeEmbedder();

        await expect(embedJobs(embedDeps(embedder), input)).rejects.toThrow();

        expect(embedder.calls).toEqual([]);
      },
    );

    it("lets a provider failure propagate and saves nothing for the batch", async () => {
      const first = await factory.jobs.create(JOB_TEXT);
      const second = await factory.jobs.create({ boardId: first.boardId });
      const embedder = new FakeEmbedder();
      embedder.failFromCall = 1;

      await expect(
        embedJobs(embedDeps(embedder), { jobIds: [first.id, second.id] }),
      ).rejects.toBeInstanceOf(EmbeddingProviderError);

      expect((await storedJob(first.id)).embedding).toBeNull();
      expect((await storedJob(second.id)).embedding).toBeNull();
    });
  });
});
