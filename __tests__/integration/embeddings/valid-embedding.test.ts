import { and, cosineDistance, isNull } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobs } from "../../../db/job-schema";
import { profiles } from "../../../db/profile-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { hasValidEmbedding } from "../../../lib/embeddings/valid-embedding";
import { accountFactories } from "../db/account-factories";
import { sparseVector } from "../db/embedding-vectors";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  EMBEDDED_BEFORE,
  jobFactories,
  OTHER_MODEL_ID,
} from "./embedding-test-helpers";

const factory = jobFactories();
const accounts = accountFactories(testDb);

const QUERY_VECTOR = sparseVector([[0, 1]]);
const CURRENT_HASH = "a".repeat(64);
const OLD_HASH = "b".repeat(64);

function embeddingOf(embeddedInputHash: string, model = EMBEDDING_MODEL_ID) {
  return {
    embedding: sparseVector([[0, 1]]),
    embeddedInputHash,
    embeddingModel: model,
    embeddedAt: EMBEDDED_BEFORE,
  };
}

describe("hasValidEmbedding", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("lets a cosine-distance query on jobs return only valid, open embeddings", async () => {
    const valid = await factory.jobs.create({
      embeddingInputHash: CURRENT_HASH,
      ...embeddingOf(CURRENT_HASH),
    });
    await factory.jobs.create({
      embeddingInputHash: CURRENT_HASH,
      ...embeddingOf(OLD_HASH),
    });
    await factory.jobs.create({
      embeddingInputHash: CURRENT_HASH,
      ...embeddingOf(CURRENT_HASH, OTHER_MODEL_ID),
    });
    await factory.jobs.create({ embeddingInputHash: CURRENT_HASH });
    await factory.jobs.create({
      embeddingInputHash: CURRENT_HASH,
      closedAt: EMBEDDED_BEFORE,
      ...embeddingOf(CURRENT_HASH),
    });

    const nearest = await testDb
      .select({ id: jobs.id })
      .from(jobs)
      .where(
        and(hasValidEmbedding(jobs, EMBEDDING_MODEL_ID), isNull(jobs.closedAt)),
      )
      .orderBy(cosineDistance(jobs.embedding, QUERY_VECTOR));

    expect(nearest).toEqual([{ id: valid.id }]);
  });

  it("applies the same rule to profiles and saved searches, never matching a missing input hash", async () => {
    const validProfile = await accounts.profiles.create({
      embeddingInputHash: CURRENT_HASH,
      ...embeddingOf(CURRENT_HASH),
    });
    await accounts.profiles.create({
      embeddingInputHash: CURRENT_HASH,
      ...embeddingOf(OLD_HASH),
    });
    await accounts.profiles.create({ ...embeddingOf(CURRENT_HASH) });
    const validSearch = await accounts.savedSearches.create({
      embeddingInputHash: CURRENT_HASH,
      ...embeddingOf(CURRENT_HASH),
    });
    await accounts.savedSearches.create({
      embeddingInputHash: CURRENT_HASH,
      ...embeddingOf(CURRENT_HASH, OTHER_MODEL_ID),
    });

    const profileRows = await testDb
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(hasValidEmbedding(profiles, EMBEDDING_MODEL_ID));
    const searchRows = await testDb
      .select({ id: savedSearches.id })
      .from(savedSearches)
      .where(hasValidEmbedding(savedSearches, EMBEDDING_MODEL_ID));

    expect(profileRows).toEqual([{ userId: validProfile.userId }]);
    expect(searchRows).toEqual([{ id: validSearch.id }]);
  });
});
