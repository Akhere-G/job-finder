import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { EMBEDDING_DAILY_JOB_LIMIT } from "../../../lib/config/parse-config";
import { listJobsNeedingEmbeddings } from "../../../lib/embeddings/list-jobs-needing-embeddings";
import { emptyTables, endConnection, testDb } from "../db";
import {
  EMBEDDED_BEFORE,
  insertEmbeddedJobs,
  jobFactories,
  NOW,
  OTHER_MODEL_ID,
  validEmbeddingOf,
} from "./embedding-test-helpers";

const factory = jobFactories();

const ANY_LIMIT = 100;
const BUDGET_LEFT = 2;
const OLDER_JOBS_COUNT = 10;
const PENDING_JOBS_COUNT = 5;
const FIRST_MILLISECOND_OF_NOW_DAY = new Date("2026-12-22T00:00:00.000Z");
const LAST_MILLISECOND_OF_PREVIOUS_DAY = new Date("2026-12-21T23:59:59.999Z");
const LAST_MILLISECOND_OF_NOW_DAY = new Date("2026-12-22T23:59:59.999Z");
const FIRST_MILLISECOND_OF_NEXT_DAY = new Date("2026-12-23T00:00:00.000Z");

const deps = (now: Date = NOW) => ({ db: testDb, now });

async function closedTemplateJob() {
  return factory.jobs.create({ closedAt: EMBEDDED_BEFORE });
}

async function pendingJobIds(boardId: string, count: number) {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const job = await factory.jobs.create({ boardId });
    ids.push(job.id);
  }
  return ids;
}

describe("listJobsNeedingEmbeddings", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("lists open jobs that are unembedded, changed or embedded with another model, and nothing else", async () => {
    const missing = await factory.jobs.create();
    const changed = await factory.jobs.create({
      ...validEmbeddingOf({ embeddingInputHash: "a".repeat(64) }),
      embeddingInputHash: "b".repeat(64),
    });
    const otherModel = await factory.jobs.create({
      ...validEmbeddingOf({ embeddingInputHash: "c".repeat(64) }),
      embeddingInputHash: "c".repeat(64),
      embeddingModel: OTHER_MODEL_ID,
    });
    await factory.jobs.create({
      ...validEmbeddingOf({ embeddingInputHash: "d".repeat(64) }),
      embeddingInputHash: "d".repeat(64),
    });
    await factory.jobs.create({ closedAt: EMBEDDED_BEFORE });

    const listed = await listJobsNeedingEmbeddings(deps(), ANY_LIMIT);

    expect([...listed].sort()).toEqual(
      [missing.id, changed.id, otherModel.id].sort(),
    );
  });

  it("leaves out non-UK jobs, which no search can rank, and lists the other location scopes", async () => {
    const uk = await factory.jobs.create({ locationScope: "uk" });
    const remote = await factory.jobs.create({
      locationScope: "remote_uk_eligible",
    });
    const unknown = await factory.jobs.create({ locationScope: "unknown" });
    await factory.jobs.create({ locationScope: "non_uk" });

    const listed = await listJobsNeedingEmbeddings(deps(), ANY_LIMIT);

    expect([...listed].sort()).toEqual([uk.id, remote.id, unknown.id].sort());
  });

  it("lists never-embedded jobs first, then the oldest embeddings, and gives the same order every time", async () => {
    const newerStale = await factory.jobs.create({
      ...validEmbeddingOf({ embeddingInputHash: "a".repeat(64) }),
      embeddedAt: new Date("2026-01-03T00:00:00.000Z"),
      embeddingInputHash: "b".repeat(64),
    });
    const olderStale = await factory.jobs.create({
      ...validEmbeddingOf({ embeddingInputHash: "a".repeat(64) }),
      embeddedAt: new Date("2026-01-02T00:00:00.000Z"),
      embeddingInputHash: "b".repeat(64),
    });
    const firstMissing = await factory.jobs.create();
    const secondMissing = await factory.jobs.create();
    const expectedOrder = [
      firstMissing.id,
      secondMissing.id,
      olderStale.id,
      newerStale.id,
    ];

    const first = await listJobsNeedingEmbeddings(deps(), ANY_LIMIT);
    const second = await listJobsNeedingEmbeddings(deps(), ANY_LIMIT);

    expect(first).toEqual(expectedOrder);
    expect(second).toEqual(expectedOrder);
  });

  it("returns at most the requested number of jobs, from the front of the order", async () => {
    const first = await factory.jobs.create();
    const second = await factory.jobs.create();
    await factory.jobs.create();

    const listed = await listJobsNeedingEmbeddings(deps(), 2);

    expect(listed).toEqual([first.id, second.id]);
  });

  describe("daily maximum", () => {
    it("returns only what is left of the day's maximum, counting embeddings made since UTC midnight", async () => {
      const template = await closedTemplateJob();
      await insertEmbeddedJobs(
        template.id,
        EMBEDDING_DAILY_JOB_LIMIT - BUDGET_LEFT,
        FIRST_MILLISECOND_OF_NOW_DAY,
        "today-",
      );
      await insertEmbeddedJobs(
        template.id,
        OLDER_JOBS_COUNT,
        LAST_MILLISECOND_OF_PREVIOUS_DAY,
        "yesterday-",
      );
      const pending = await pendingJobIds(template.boardId, PENDING_JOBS_COUNT);

      const listed = await listJobsNeedingEmbeddings(deps(), ANY_LIMIT);

      expect(listed).toEqual(pending.slice(0, BUDGET_LEFT));
    });

    it("lists nothing once the day's maximum is used, and lists again from the next UTC midnight", async () => {
      const template = await closedTemplateJob();
      await insertEmbeddedJobs(
        template.id,
        EMBEDDING_DAILY_JOB_LIMIT,
        LAST_MILLISECOND_OF_NOW_DAY,
        "today-",
      );
      const pending = await pendingJobIds(template.boardId, PENDING_JOBS_COUNT);

      const sameDay = await listJobsNeedingEmbeddings(
        deps(LAST_MILLISECOND_OF_NOW_DAY),
        ANY_LIMIT,
      );
      const nextDay = await listJobsNeedingEmbeddings(
        deps(FIRST_MILLISECOND_OF_NEXT_DAY),
        ANY_LIMIT,
      );

      expect(sameDay).toEqual([]);
      expect(nextDay).toEqual(pending);
    });
  });
});
