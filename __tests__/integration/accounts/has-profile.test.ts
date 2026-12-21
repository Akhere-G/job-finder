import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { hasProfile } from "../../../lib/accounts/has-profile";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const factory = accountFactories(testDb);

describe("hasProfile", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("is false for a person who has not created a profile", async () => {
    const user = await factory.users.create();

    expect(await hasProfile(testDb, user.id)).toBe(false);
  });

  it("is true for the person who owns a profile, and false for anyone else", async () => {
    const owner = await factory.profiles.create();
    const other = await factory.users.create();

    expect(await hasProfile(testDb, owner.userId)).toBe(true);
    expect(await hasProfile(testDb, other.id)).toBe(false);
  });
});
