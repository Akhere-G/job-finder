import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "../../../db/auth-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { accountFactories } from "./account-factories";
import {
  captureDatabaseError,
  CHECK_VIOLATION,
  FOREIGN_KEY_VIOLATION,
} from "./database-error";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";

const SEARCH_USER_FOREIGN_KEY = "saved_searches_user_id_users_id_fkey";
const MISSING_USER_ID = "00000000-0000-0000-0000-000000000000";
const INVALID_TEXT_REPRESENTATION = "22P02";
const STRING_DATA_RIGHT_TRUNCATION = "22001";
const MAX_NAME_LENGTH = 80;
const CRITERIA_HASH_LENGTH = 64;
const CRITERIA = { roles: ["backend engineer"], location: "london" };

const factory = accountFactories(testDb);

async function findSavedSearch(id: string) {
  const [savedSearch] = await testDb
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.id, id));
  return savedSearch;
}

async function findSavedSearchesOf(userId: string) {
  return testDb
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.userId, userId));
}

describe("saved searches constraints", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  describe("defaults", () => {
    it("starts an active search at criteria version 1 with alerts off", async () => {
      const created = await factory.savedSearches.create();

      expect(await findSavedSearch(created.id)).toMatchObject({
        status: "active",
        criteriaVersion: 1,
        alertsEnabled: false,
      });
    });

    it("stores the criteria as given", async () => {
      const created = await factory.savedSearches.create({
        criteria: CRITERIA,
      });

      expect(await findSavedSearch(created.id)).toMatchObject({
        criteria: CRITERIA,
      });
    });
  });

  describe("ownership", () => {
    it("rejects a search for a user that does not exist", async () => {
      const error = await captureDatabaseError(
        factory.savedSearches.create({ userId: MISSING_USER_ID }),
      );

      expect(error).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: SEARCH_USER_FOREIGN_KEY,
      });
    });

    it("deletes every search of a user when the user is deleted", async () => {
      const user = await factory.users.create();
      await factory.savedSearches.create({ userId: user.id });
      await factory.savedSearches.create({ userId: user.id });
      const other = await factory.savedSearches.create();

      await testDb.delete(users).where(eq(users.id, user.id));

      expect(await findSavedSearchesOf(user.id)).toEqual([]);
      expect(await findSavedSearch(other.id)).toBeDefined();
    });

    it("allows one user to keep several active searches", async () => {
      const user = await factory.users.create();

      await factory.savedSearches.create({ userId: user.id, status: "active" });
      await factory.savedSearches.create({ userId: user.id, status: "active" });
      await factory.savedSearches.create({ userId: user.id, status: "active" });

      const stored = await findSavedSearchesOf(user.id);
      expect(stored.map((search) => search.status)).toEqual([
        "active",
        "active",
        "active",
      ]);
    });

    it("allows two searches with the same name and criteria", async () => {
      const user = await factory.users.create();

      await factory.savedSearches.create({ userId: user.id, name: "Same" });
      await factory.savedSearches.create({ userId: user.id, name: "Same" });

      expect(await findSavedSearchesOf(user.id)).toHaveLength(2);
    });
  });

  describe("name", () => {
    it.each([1, MAX_NAME_LENGTH])(
      "accepts a name of %i characters",
      async (length) => {
        const name = "n".repeat(length);

        const created = await factory.savedSearches.create({ name });

        expect(await findSavedSearch(created.id)).toMatchObject({ name });
      },
    );

    it("rejects an empty name", async () => {
      const error = await captureDatabaseError(
        factory.savedSearches.create({ name: "" }),
      );

      expect(error).toMatchObject({ code: CHECK_VIOLATION });
    });

    it("rejects a name longer than 80 characters", async () => {
      const error = await captureDatabaseError(
        factory.savedSearches.create({ name: "n".repeat(MAX_NAME_LENGTH + 1) }),
      );

      expect(error).toMatchObject({ code: CHECK_VIOLATION });
    });
  });

  describe("criteria hash", () => {
    it("accepts a hash of 64 characters", async () => {
      const criteriaHash = "b".repeat(CRITERIA_HASH_LENGTH);

      const created = await factory.savedSearches.create({ criteriaHash });

      expect(await findSavedSearch(created.id)).toMatchObject({ criteriaHash });
    });

    it("rejects a hash longer than 64 characters", async () => {
      const error = await captureDatabaseError(
        factory.savedSearches.create({
          criteriaHash: "b".repeat(CRITERIA_HASH_LENGTH + 1),
        }),
      );

      expect(error).toMatchObject({ code: STRING_DATA_RIGHT_TRUNCATION });
    });
  });

  describe("criteria version", () => {
    it("accepts criteria version 1", async () => {
      const created = await factory.savedSearches.create({
        criteriaVersion: 1,
      });

      expect(await findSavedSearch(created.id)).toMatchObject({
        criteriaVersion: 1,
      });
    });

    it.each([0, -1])("rejects criteria version %i", async (version) => {
      const error = await captureDatabaseError(
        factory.savedSearches.create({ criteriaVersion: version }),
      );

      expect(error).toMatchObject({ code: CHECK_VIOLATION });
    });
  });

  describe("status", () => {
    it.each(["active", "paused", "archived"] as const)(
      "accepts the %s status",
      async (status) => {
        const created = await factory.savedSearches.create({ status });

        expect(await findSavedSearch(created.id)).toMatchObject({ status });
      },
    );

    it("rejects a status outside active, paused and archived", async () => {
      const user = await factory.users.create();

      const error = await captureDatabaseError(
        testDb.execute(sql`
          INSERT INTO saved_searches (user_id, name, criteria, criteria_hash, status)
          VALUES (${user.id}, 'Search', '{}'::jsonb, ${"a".repeat(CRITERIA_HASH_LENGTH)}, 'deleted')
        `),
      );

      expect(error).toMatchObject({ code: INVALID_TEXT_REPRESENTATION });
    });
  });
});
