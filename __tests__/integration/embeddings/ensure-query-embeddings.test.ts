import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { profiles } from "../../../db/profile-schema";
import { relations } from "../../../db/schema";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { ensureQueryEmbeddings } from "../../../lib/embeddings/ensure-query-embeddings";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import { findSavedSearch, insertRun } from "../db/search-run-fixtures";
import {
  FakeEmbedder,
  NOW,
  OTHER_MODEL_ID,
  vectorFor,
} from "./embedding-test-helpers";
import {
  CHANGED_PROFILE_SUMMARY,
  CHANGED_PROFILE_TEXT,
  EDITED_SEARCH_CRITERIA,
  EDITED_SEARCH_TEXT,
  EMAIL_LOCAL_PART,
  FOREIGN_HASH,
  INITIAL_PROFILE_TEXT,
  INITIAL_SEARCH_TEXT,
  PHONE_NUMBER,
  changeProfileSummary,
  clearProfileContent,
  createAccountWithSearch,
  editSearchCriteria,
  findProfile,
  hashOf,
  profileReadsValid,
  searchReadsValid,
} from "./query-embedding-fixtures";

const ONE_HOUR_MS = 60 * 60 * 1000;
const LATER = new Date(NOW.getTime() + ONE_HOUR_MS);
const EDITED_VERSION = 2;
const OLD_VERSION = 1;

type EnsureDb = Parameters<typeof ensureQueryEmbeddings>[0]["db"];

function deps(embedder: FakeEmbedder, now: Date = NOW) {
  return { db: testDb, embedder, now };
}

function sortedTexts(texts: string[]): string[] {
  return [...texts].sort();
}

function loggingDb(statements: string[]): EnsureDb {
  return drizzle({
    client: testDb.$client,
    relations,
    logger: {
      logQuery(query: string) {
        statements.push(query.toLowerCase());
      },
    },
  });
}

describe("ensureQueryEmbeddings", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("embeds a missing Profile and search together in one call and stores valid embeddings", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();

    await ensureQueryEmbeddings(deps(embedder), run);

    expect(embedder.calls).toHaveLength(1);
    expect(sortedTexts(embedder.calls[0])).toEqual(
      sortedTexts([INITIAL_PROFILE_TEXT, INITIAL_SEARCH_TEXT]),
    );
    expect(await findProfile(userId)).toMatchObject({
      embeddingInputHash: hashOf(INITIAL_PROFILE_TEXT),
      embeddedInputHash: hashOf(INITIAL_PROFILE_TEXT),
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: NOW,
      embedding: vectorFor(INITIAL_PROFILE_TEXT),
    });
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddingInputHash: hashOf(INITIAL_SEARCH_TEXT),
      embeddedInputHash: hashOf(INITIAL_SEARCH_TEXT),
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: NOW,
      embedding: vectorFor(INITIAL_SEARCH_TEXT),
    });
  });

  it("sends the provider no contact details and no part of the account holder's name or email", async () => {
    const { run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();

    await ensureQueryEmbeddings(deps(embedder), run);

    const sent = embedder.calls.flat().join("\n");
    for (const forbidden of [
      "@",
      "work.example",
      "7700",
      PHONE_NUMBER,
      EMAIL_LOCAL_PART,
      "Jane",
      "Marie",
      "Doe",
    ]) {
      expect(sent).not.toContain(forbidden);
    }
    expect(sent).toContain("payment APIs");
    expect(sent).toContain("typescript");
  });

  it("does not call the embedder again when nothing changed", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    await ensureQueryEmbeddings(deps(embedder), run);

    await ensureQueryEmbeddings(deps(embedder, LATER), run);

    expect(embedder.calls).toHaveLength(1);
    expect((await findProfile(userId)).embeddedAt).toEqual(NOW);
    expect((await findSavedSearch(savedSearchId)).embeddedAt).toEqual(NOW);
  });

  it("re-embeds only the Profile when its summary changed", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    await ensureQueryEmbeddings(deps(embedder), run);
    await changeProfileSummary(userId, CHANGED_PROFILE_SUMMARY);

    await ensureQueryEmbeddings(deps(embedder, LATER), run);

    expect(embedder.calls).toHaveLength(2);
    expect(embedder.calls[1]).toEqual([CHANGED_PROFILE_TEXT]);
    expect(await findProfile(userId)).toMatchObject({
      embeddingInputHash: hashOf(CHANGED_PROFILE_TEXT),
      embeddedInputHash: hashOf(CHANGED_PROFILE_TEXT),
      embeddedAt: LATER,
      embedding: vectorFor(CHANGED_PROFILE_TEXT),
    });
    expect((await findSavedSearch(savedSearchId)).embeddedAt).toEqual(NOW);
  });

  it("re-embeds a Profile whose embedding came from another model", async () => {
    const { userId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    await ensureQueryEmbeddings(deps(embedder), run);
    await testDb
      .update(profiles)
      .set({ embeddingModel: OTHER_MODEL_ID })
      .where(eq(profiles.userId, userId));

    await ensureQueryEmbeddings(deps(embedder, LATER), run);

    expect(embedder.calls).toHaveLength(2);
    expect(embedder.calls[1]).toEqual([INITIAL_PROFILE_TEXT]);
    expect(await findProfile(userId)).toMatchObject({
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: LATER,
    });
  });

  it("re-embeds only the search when its criteria were edited and the run carries the new criteria_version", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    await ensureQueryEmbeddings(deps(embedder), run);
    const editedRun = await editSearchCriteria(savedSearchId, EDITED_VERSION);

    await ensureQueryEmbeddings(deps(embedder, LATER), editedRun);

    expect(embedder.calls).toHaveLength(2);
    expect(embedder.calls[1]).toEqual([EDITED_SEARCH_TEXT]);
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddingInputHash: hashOf(EDITED_SEARCH_TEXT),
      embeddedInputHash: hashOf(EDITED_SEARCH_TEXT),
      embeddedAt: LATER,
      embedding: vectorFor(EDITED_SEARCH_TEXT),
    });
    expect((await findProfile(userId)).embeddedAt).toEqual(NOW);
  });

  it("leaves a newer search embedding alone when a run for an older criteria_version executes", async () => {
    const {
      userId,
      savedSearchId,
      run: oldRun,
    } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    const currentRun = await editSearchCriteria(savedSearchId, EDITED_VERSION);
    await ensureQueryEmbeddings(deps(embedder), currentRun);
    await changeProfileSummary(userId, CHANGED_PROFILE_SUMMARY);

    await ensureQueryEmbeddings(deps(embedder, LATER), oldRun);

    expect(embedder.calls).toHaveLength(2);
    expect(embedder.calls[1]).toEqual([CHANGED_PROFILE_TEXT]);
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddingInputHash: hashOf(EDITED_SEARCH_TEXT),
      embeddedInputHash: hashOf(EDITED_SEARCH_TEXT),
      embeddedAt: NOW,
      embedding: vectorFor(EDITED_SEARCH_TEXT),
    });
  });

  it("does not embed a search for a run of an older criteria_version that was never embedded", async () => {
    const { savedSearchId, run } = await createAccountWithSearch({
      criteriaVersion: EDITED_VERSION,
      runCriteriaVersion: OLD_VERSION,
    });
    const embedder = new FakeEmbedder();

    await ensureQueryEmbeddings(deps(embedder), run);

    expect(embedder.calls.flat()).not.toContain(INITIAL_SEARCH_TEXT);
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddingInputHash: null,
      embedding: null,
      embeddedInputHash: null,
    });
  });

  it("embeds the search alone when the account has no Profile", async () => {
    const { savedSearchId, run } = await createAccountWithSearch({
      withProfile: false,
    });
    const embedder = new FakeEmbedder();

    await ensureQueryEmbeddings(deps(embedder), run);

    expect(embedder.calls).toEqual([[INITIAL_SEARCH_TEXT]]);
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddedInputHash: hashOf(INITIAL_SEARCH_TEXT),
      embeddingModel: EMBEDDING_MODEL_ID,
    });
  });

  it("stores no vector for a hash that changed while the provider was answering", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    embedder.beforeAnswering = async () => {
      await testDb
        .update(profiles)
        .set({ embeddingInputHash: FOREIGN_HASH })
        .where(eq(profiles.userId, userId));
    };

    await ensureQueryEmbeddings(deps(embedder), run);

    expect(await findProfile(userId)).toMatchObject({
      embeddingInputHash: FOREIGN_HASH,
      embedding: null,
      embeddedInputHash: null,
      embeddingModel: null,
      embeddedAt: null,
    });
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddedInputHash: hashOf(INITIAL_SEARCH_TEXT),
    });
  });

  it("writes nothing and rethrows when the provider fails", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    embedder.failFromCall = 1;

    await expect(ensureQueryEmbeddings(deps(embedder), run)).rejects.toThrow();

    expect(await findProfile(userId)).toMatchObject({
      embedding: null,
      embeddedInputHash: null,
    });
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embedding: null,
      embeddedInputHash: null,
    });
  });

  it("stops a Profile reading as valid once its content changed and the provider then fails", async () => {
    const { userId, run } = await createAccountWithSearch();
    await ensureQueryEmbeddings(deps(new FakeEmbedder()), run);
    expect(await profileReadsValid(userId)).toBe(true);
    await changeProfileSummary(userId, CHANGED_PROFILE_SUMMARY);
    const failing = new FakeEmbedder();
    failing.failFromCall = 1;

    await expect(
      ensureQueryEmbeddings(deps(failing, LATER), run),
    ).rejects.toThrow();

    expect(failing.calls).toEqual([[CHANGED_PROFILE_TEXT]]);
    expect(await profileReadsValid(userId)).toBe(false);
    expect((await findProfile(userId)).embeddingInputHash).toBe(
      hashOf(CHANGED_PROFILE_TEXT),
    );
  });

  it("stops a search reading as valid once its criteria changed and the provider then fails", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    await ensureQueryEmbeddings(deps(new FakeEmbedder()), run);
    expect(await searchReadsValid(savedSearchId)).toBe(true);
    const editedRun = await editSearchCriteria(savedSearchId, EDITED_VERSION);
    const failing = new FakeEmbedder();
    failing.failFromCall = 1;

    await expect(
      ensureQueryEmbeddings(deps(failing, LATER), editedRun),
    ).rejects.toThrow();

    expect(failing.calls).toEqual([[EDITED_SEARCH_TEXT]]);
    expect(await searchReadsValid(savedSearchId)).toBe(false);
    expect((await findSavedSearch(savedSearchId)).embeddingInputHash).toBe(
      hashOf(EDITED_SEARCH_TEXT),
    );
    expect(await profileReadsValid(userId)).toBe(true);
  });

  it("does not store the old text's vector as valid when the Profile changed while the provider was answering, and embeds the new text next time", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    embedder.beforeAnswering = async () => {
      await changeProfileSummary(userId, CHANGED_PROFILE_SUMMARY);
    };

    await ensureQueryEmbeddings(deps(embedder), run);

    expect(await profileReadsValid(userId)).toBe(false);
    expect(await findProfile(userId)).toMatchObject({
      summary: CHANGED_PROFILE_SUMMARY,
      embedding: null,
      embeddedInputHash: null,
    });
    expect(await searchReadsValid(savedSearchId)).toBe(true);
    embedder.beforeAnswering = null;

    await ensureQueryEmbeddings(deps(embedder, LATER), run);

    expect(embedder.calls).toHaveLength(2);
    expect(embedder.calls[1]).toEqual([CHANGED_PROFILE_TEXT]);
    expect(await profileReadsValid(userId)).toBe(true);
    expect(await findProfile(userId)).toMatchObject({
      embeddedInputHash: hashOf(CHANGED_PROFILE_TEXT),
      embeddedAt: LATER,
      embedding: vectorFor(CHANGED_PROFILE_TEXT),
    });
  });

  it("stores no vector for the old criteria when the search criteria_version rose while the provider was answering, and embeds the new criteria next time", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    embedder.beforeAnswering = async () => {
      await editSearchCriteria(savedSearchId, EDITED_VERSION);
    };

    await ensureQueryEmbeddings(deps(embedder), run);

    expect(await searchReadsValid(savedSearchId)).toBe(false);
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      criteriaVersion: EDITED_VERSION,
      criteria: EDITED_SEARCH_CRITERIA,
      embedding: null,
      embeddedInputHash: null,
      embeddingModel: null,
      embeddedAt: null,
    });
    expect(await profileReadsValid(userId)).toBe(true);
    embedder.beforeAnswering = null;
    const editedRun = await insertRun(savedSearchId, {
      criteriaVersion: EDITED_VERSION,
      criteriaSnapshot: EDITED_SEARCH_CRITERIA,
    });

    await ensureQueryEmbeddings(deps(embedder, LATER), editedRun);

    expect(embedder.calls).toHaveLength(2);
    expect(embedder.calls[1]).toEqual([EDITED_SEARCH_TEXT]);
    expect(await searchReadsValid(savedSearchId)).toBe(true);
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddedInputHash: hashOf(EDITED_SEARCH_TEXT),
      embeddedAt: LATER,
    });
  });

  it("stops a Profile reading as valid once its content was cleared, without calling the provider for empty text", async () => {
    const { userId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    await ensureQueryEmbeddings(deps(embedder), run);
    await clearProfileContent(userId);

    await ensureQueryEmbeddings(deps(embedder, LATER), run);
    await ensureQueryEmbeddings(deps(embedder, LATER), run);

    expect(embedder.calls).toHaveLength(1);
    expect(await profileReadsValid(userId)).toBe(false);
  });

  it("never selects the vector column when it reads profiles and saved searches", async () => {
    const { run } = await createAccountWithSearch();
    const statements: string[] = [];
    await ensureQueryEmbeddings(
      { db: loggingDb(statements), embedder: new FakeEmbedder(), now: NOW },
      run,
    );
    await ensureQueryEmbeddings(
      { db: loggingDb(statements), embedder: new FakeEmbedder(), now: LATER },
      run,
    );

    const vectorColumn = /"embedding"/;
    const touched = statements.filter(
      (statement) =>
        statement.includes('"profiles"') ||
        statement.includes('"saved_searches"'),
    );
    const reads = touched.filter((statement) => statement.startsWith("select"));
    const returned = touched
      .filter((statement) => statement.startsWith("update"))
      .map((statement) => statement.split(" returning ")[1] ?? "");
    expect(reads.length).toBeGreaterThan(0);
    for (const read of reads) expect(read).not.toMatch(vectorColumn);
    for (const tail of returned) expect(tail).not.toMatch(vectorColumn);
  });
});
