import { cosineDistance, eq, isNotNull, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { EMBEDDING_DIMENSIONS } from "../../../db/embedding-schema";
import { jobs } from "../../../db/job-schema";
import { profiles } from "../../../db/profile-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { accountFactories } from "./account-factories";
import {
  sparseVector,
  TEST_EMBEDDED_AT,
  TEST_EMBEDDED_INPUT_HASH,
  TEST_EMBEDDING_DIMENSIONS,
  TEST_EMBEDDING_MODEL,
} from "./embedding-vectors";
import { testFactories } from "./factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";

const NEAREST_RESULT_LIMIT = 2;

const catalogue = testFactories(testDb);
const accounts = accountFactories(testDb);

function embeddingFields(embedding: number[]) {
  return {
    embedding,
    embeddedInputHash: TEST_EMBEDDED_INPUT_HASH,
    embeddingModel: TEST_EMBEDDING_MODEL,
    embeddedAt: TEST_EMBEDDED_AT,
  };
}

describe("embedding schema", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("exports the dimension the database columns use", async () => {
    const result = await testDb.execute<{ column_type: string }>(sql`
      SELECT format_type(a.atttypid, a.atttypmod) AS column_type
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relname = 'jobs'
        AND a.attname = 'embedding'
    `);

    expect(EMBEDDING_DIMENSIONS).toBe(TEST_EMBEDDING_DIMENSIONS);
    expect(result.rows).toEqual([
      { column_type: `vector(${EMBEDDING_DIMENSIONS})` },
    ]);
  });

  it("reads back a job embedding written through the schema", async () => {
    const job = await catalogue.jobs.create();
    const embedding = sparseVector([
      [0, 0.5],
      [9, 0.25],
    ]);

    await testDb
      .update(jobs)
      .set(embeddingFields(embedding))
      .where(eq(jobs.id, job.id));

    const stored = await testDb.query.jobs.findFirst({ where: { id: job.id } });
    expect(stored).toMatchObject(embeddingFields(embedding));
  });

  it("reads back a Profile embedding written through the schema", async () => {
    const profile = await accounts.profiles.create();
    const embedding = sparseVector([[1, 1]]);

    await testDb
      .update(profiles)
      .set(embeddingFields(embedding))
      .where(eq(profiles.userId, profile.userId));

    const stored = await testDb.query.profiles.findFirst({
      where: { userId: profile.userId },
    });
    expect(stored).toMatchObject(embeddingFields(embedding));
  });

  it("reads back a SavedSearch embedding written through the schema", async () => {
    const search = await accounts.savedSearches.create();
    const embedding = sparseVector([[2, 1]]);

    await testDb
      .update(savedSearches)
      .set(embeddingFields(embedding))
      .where(eq(savedSearches.id, search.id));

    const stored = await testDb.query.savedSearches.findFirst({
      where: { id: search.id },
    });
    expect(stored).toMatchObject(embeddingFields(embedding));
  });

  it("orders jobs by exact cosine distance and leaves out jobs with no embedding", async () => {
    const orthogonal = await catalogue.jobs.create();
    const closest = await catalogue.jobs.create();
    const near = await catalogue.jobs.create();
    await catalogue.jobs.create();
    const queryEmbedding = sparseVector([
      [0, 1],
      [1, 0.1],
    ]);
    const embeddingsById: [string, number[]][] = [
      [orthogonal.id, sparseVector([[2, 1]])],
      [
        closest.id,
        sparseVector([
          [0, 0.9],
          [1, 0.1],
        ]),
      ],
      [near.id, sparseVector([[0, 1]])],
    ];
    for (const [id, embedding] of embeddingsById) {
      await testDb
        .update(jobs)
        .set(embeddingFields(embedding))
        .where(eq(jobs.id, id));
    }

    const nearest = await testDb
      .select({ id: jobs.id })
      .from(jobs)
      .where(isNotNull(jobs.embedding))
      .orderBy(cosineDistance(jobs.embedding, queryEmbedding))
      .limit(NEAREST_RESULT_LIMIT);

    expect(nearest.map((row) => row.id)).toEqual([closest.id, near.id]);
  });
});
