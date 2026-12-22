import { sql } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { EMBEDDING_BATCH_SIZE } from "../../../lib/config/parse-config";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { EmbeddingProviderError } from "../../../lib/embeddings/embedding-provider-error";
import { embedJobBatch } from "../../../lib/embeddings/embed-job-batch";
import { embedPendingJobs } from "../../../lib/embeddings/embed-pending-jobs";
import { listJobsNeedingEmbeddings } from "../../../lib/embeddings/list-jobs-needing-embeddings";
import { emptyTables, endConnection, testDb } from "../db";
import {
  EMBEDDED_BEFORE,
  FakeEmbedder,
  jobFactories,
  NOW,
  OTHER_MODEL_ID,
  textOf,
  vectorFor,
} from "./embedding-test-helpers";

const factory = jobFactories();

const ANY_LIMIT = 1000;
const UNKNOWN_JOB_ID = "11111111-1111-4111-8111-111111111111";
const CHANGED_TITLE = "Staff Platform Engineer";
const CHANGED_DESCRIPTION = "Rewritten description";
const FIRST_HASH = "a".repeat(64);
const SECOND_HASH = "b".repeat(64);
const CHANGED_HASH = "c".repeat(64);
const STEADY_TITLE = "Steady Role";
const SECOND_TITLE = "Second Role";
const EXTRA_JOBS_PAST_ONE_BATCH = 5;
const SMALL_LIMIT = 2;

const JOB_TEXT = {
  title: "Backend Engineer",
  locationText: "London, UK",
  description: "Build APIs.",
};

function deps(embedder: FakeEmbedder) {
  return { db: testDb, embedder, now: NOW };
}

function pendingJobs() {
  return listJobsNeedingEmbeddings({ db: testDb, now: NOW }, ANY_LIMIT);
}

async function storedJob(id: string) {
  const job = await testDb.query.jobs.findFirst({ where: { id } });
  if (!job) throw new Error("Job not found");
  return job;
}

async function openTransactionCount(): Promise<number> {
  const result = await testDb.execute<{ count: number }>(sql`
    SELECT count(*)::int AS count FROM pg_stat_activity
    WHERE datname = current_database() AND state LIKE 'idle in transaction%'
  `);
  return result.rows[0].count;
}

async function createJobs(count: number) {
  const first = await factory.jobs.create();
  const ids = [first.id];
  for (let index = 1; index < count; index += 1) {
    const job = await factory.jobs.create({ boardId: first.boardId });
    ids.push(job.id);
  }
  return ids;
}

afterAll(endConnection);

describe("embedJobBatch", () => {
  beforeEach(emptyTables);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("embeds each job from its own text and stores the vector, the hash it read, the model and the time", async () => {
    const first = await factory.jobs.create({
      ...JOB_TEXT,
      embeddingInputHash: FIRST_HASH,
    });
    const second = await factory.jobs.create({
      boardId: first.boardId,
      title: "Data Scientist",
      locationText: null,
      description: null,
      embeddingInputHash: SECOND_HASH,
    });
    const embedder = new FakeEmbedder();

    const result = await embedJobBatch(deps(embedder), [first.id, second.id]);

    expect(result).toEqual({ embedded: 2, skipped: 0 });
    expect(embedder.calls).toHaveLength(1);
    expect([...embedder.calls[0]].sort()).toEqual(
      [textOf(JOB_TEXT), "Data Scientist"].sort(),
    );
    expect(await storedJob(first.id)).toMatchObject({
      embedding: vectorFor(textOf(JOB_TEXT)),
      embeddedInputHash: FIRST_HASH,
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: NOW,
    });
    expect(await storedJob(second.id)).toMatchObject({
      embedding: vectorFor("Data Scientist"),
      embeddedInputHash: SECOND_HASH,
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: NOW,
    });
    expect(await pendingJobs()).toEqual([]);
  });

  it("does not hold a transaction open while the provider is called", async () => {
    const job = await factory.jobs.create(JOB_TEXT);
    const embedder = new FakeEmbedder();
    const openDuringCall: number[] = [];
    embedder.beforeAnswering = async () => {
      openDuringCall.push(await openTransactionCount());
    };

    await embedJobBatch(deps(embedder), [job.id]);

    expect(openDuringCall).toEqual([0]);
  });

  it("does not send closed or unknown jobs to the provider and counts them as skipped", async () => {
    const open = await factory.jobs.create(JOB_TEXT);
    const closed = await factory.jobs.create({
      boardId: open.boardId,
      closedAt: EMBEDDED_BEFORE,
    });
    const embedder = new FakeEmbedder();

    const result = await embedJobBatch(deps(embedder), [
      open.id,
      closed.id,
      UNKNOWN_JOB_ID,
    ]);

    expect(result).toEqual({ embedded: 1, skipped: 2 });
    expect(embedder.calls).toEqual([[textOf(JOB_TEXT)]]);
    expect((await storedJob(closed.id)).embedding).toBeNull();
  });

  it("does not overwrite a job that changed while the batch ran, and embeds it from its new text next time", async () => {
    const changing = await factory.jobs.create({
      ...JOB_TEXT,
      embeddingInputHash: FIRST_HASH,
    });
    const steady = await factory.jobs.create({
      boardId: changing.boardId,
      title: STEADY_TITLE,
      embeddingInputHash: SECOND_HASH,
    });
    const embedder = new FakeEmbedder();
    embedder.beforeAnswering = async () => {
      await testDb.execute(sql`
        UPDATE jobs
        SET title = ${CHANGED_TITLE}, description = ${CHANGED_DESCRIPTION},
            embedding_input_hash = ${CHANGED_HASH}
        WHERE id = ${changing.id}
      `);
    };

    const result = await embedJobBatch(deps(embedder), [
      changing.id,
      steady.id,
    ]);

    expect(result).toEqual({ embedded: 1, skipped: 1 });
    expect(await storedJob(changing.id)).toMatchObject({
      embedding: null,
      embeddedInputHash: null,
      embeddingModel: null,
      embeddedAt: null,
    });
    expect((await storedJob(steady.id)).embedding).toEqual(
      vectorFor(STEADY_TITLE),
    );
    expect(await pendingJobs()).toEqual([changing.id]);

    const retryEmbedder = new FakeEmbedder();
    const retry = await embedJobBatch(deps(retryEmbedder), [changing.id]);

    const changedText = textOf({
      title: CHANGED_TITLE,
      locationText: JOB_TEXT.locationText,
      description: CHANGED_DESCRIPTION,
    });
    expect(retry).toEqual({ embedded: 1, skipped: 0 });
    expect(retryEmbedder.calls).toEqual([[changedText]]);
    expect(await storedJob(changing.id)).toMatchObject({
      embedding: vectorFor(changedText),
      embeddedInputHash: CHANGED_HASH,
    });
  });

  it("does not write a job that was closed while the batch ran", async () => {
    const closing = await factory.jobs.create(JOB_TEXT);
    const embedder = new FakeEmbedder();
    embedder.beforeAnswering = async () => {
      await testDb.execute(
        sql`UPDATE jobs SET closed_at = ${EMBEDDED_BEFORE.toISOString()}::timestamptz WHERE id = ${closing.id}`,
      );
    };

    const result = await embedJobBatch(deps(embedder), [closing.id]);

    expect(result).toEqual({ embedded: 0, skipped: 1 });
    expect((await storedJob(closing.id)).embedding).toBeNull();
  });

  it("saves nothing for the whole batch when the provider fails, calls it once, logs no job text, and leaves the jobs eligible", async () => {
    const first = await factory.jobs.create(JOB_TEXT);
    const second = await factory.jobs.create({
      boardId: first.boardId,
      title: SECOND_TITLE,
    });
    const embedder = new FakeEmbedder();
    embedder.failFromCall = 1;
    const logged: string[] = [];
    for (const channel of ["log", "info", "warn", "error"] as const) {
      vi.spyOn(console, channel).mockImplementation((...args: unknown[]) => {
        logged.push(args.map(String).join(" "));
      });
    }

    const failure = await embedJobBatch(deps(embedder), [
      first.id,
      second.id,
    ]).then(
      () => null,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(EmbeddingProviderError);
    expect(embedder.calls).toHaveLength(1);
    expect((await storedJob(first.id)).embedding).toBeNull();
    expect((await storedJob(second.id)).embedding).toBeNull();
    expect(await pendingJobs()).toEqual([first.id, second.id]);
    const events = logged.map((line) => JSON.parse(line) as { event?: string });
    expect(events.some((entry) => typeof entry.event === "string")).toBe(true);
    expect(logged.join("\n")).not.toContain(JOB_TEXT.title);
    expect(logged.join("\n")).not.toContain(SECOND_TITLE);
  });

  it("re-embeds a job after the configured model changes and replaces the old vector", async () => {
    const job = await factory.jobs.create(JOB_TEXT);
    await embedJobBatch(deps(new FakeEmbedder()), [job.id]);
    await testDb.execute(
      sql`UPDATE jobs SET embedding_model = ${OTHER_MODEL_ID} WHERE id = ${job.id}`,
    );
    const secondEmbedder = new FakeEmbedder();
    secondEmbedder.version = 1;

    const listed = await pendingJobs();
    const result = await embedJobBatch(deps(secondEmbedder), listed);

    expect(listed).toEqual([job.id]);
    expect(result).toEqual({ embedded: 1, skipped: 0 });
    expect(await storedJob(job.id)).toMatchObject({
      embedding: vectorFor(textOf(JOB_TEXT), 1),
      embeddingModel: EMBEDDING_MODEL_ID,
    });
  });
});

describe("embedPendingJobs", () => {
  beforeEach(emptyTables);

  it("embeds the listed jobs in batches of the configured size and never calls the provider again for unchanged jobs", async () => {
    await createJobs(EMBEDDING_BATCH_SIZE + EXTRA_JOBS_PAST_ONE_BATCH);
    const embedder = new FakeEmbedder();

    const first = await embedPendingJobs(deps(embedder), { limit: ANY_LIMIT });
    const secondEmbedder = new FakeEmbedder();
    const second = await embedPendingJobs(deps(secondEmbedder), {
      limit: ANY_LIMIT,
    });

    expect(first).toEqual({
      embedded: EMBEDDING_BATCH_SIZE + EXTRA_JOBS_PAST_ONE_BATCH,
      skipped: 0,
      failed: false,
    });
    expect(embedder.calls.map((texts) => texts.length)).toEqual([
      EMBEDDING_BATCH_SIZE,
      EXTRA_JOBS_PAST_ONE_BATCH,
    ]);
    expect(second).toEqual({ embedded: 0, skipped: 0, failed: false });
    expect(secondEmbedder.calls).toEqual([]);
  });

  it("embeds no more than the limit it is given", async () => {
    await createJobs(EXTRA_JOBS_PAST_ONE_BATCH);
    const embedder = new FakeEmbedder();

    const result = await embedPendingJobs(deps(embedder), {
      limit: SMALL_LIMIT,
    });

    expect(result).toEqual({
      embedded: SMALL_LIMIT,
      skipped: 0,
      failed: false,
    });
    expect(await pendingJobs()).toHaveLength(
      EXTRA_JOBS_PAST_ONE_BATCH - SMALL_LIMIT,
    );
  });

  it("stops at the first failed batch, keeps the earlier batches and leaves the rest eligible", async () => {
    await createJobs(EMBEDDING_BATCH_SIZE * 2 + EXTRA_JOBS_PAST_ONE_BATCH);
    const embedder = new FakeEmbedder();
    embedder.failFromCall = 2;

    const result = await embedPendingJobs(deps(embedder), { limit: ANY_LIMIT });

    expect(result).toEqual({
      embedded: EMBEDDING_BATCH_SIZE,
      skipped: 0,
      failed: true,
    });
    expect(embedder.calls).toHaveLength(2);
    expect(await pendingJobs()).toHaveLength(
      EMBEDDING_BATCH_SIZE + EXTRA_JOBS_PAST_ONE_BATCH,
    );
  });
});
