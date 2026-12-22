import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { accounts } from "../../../db/auth-schema";
import { hasPassword } from "../../../lib/accounts/has-password";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const factory = accountFactories(testDb);

async function addAccount(
  userId: string,
  providerId: string,
  password: string | null,
) {
  await testDb
    .insert(accounts)
    .values({ userId, providerId, accountId: userId, password });
}

describe("hasPassword", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("is true for a person with an email and password sign-in", async () => {
    const user = await factory.users.create();
    await addAccount(user.id, "credential", "hashed-password");

    expect(await hasPassword(testDb, user.id)).toBe(true);
  });

  it("is false for a person who only signs in with Google", async () => {
    const user = await factory.users.create();
    await addAccount(user.id, "google", null);

    expect(await hasPassword(testDb, user.id)).toBe(false);
  });

  it("is false for someone else's password", async () => {
    const owner = await factory.users.create();
    const other = await factory.users.create();
    await addAccount(owner.id, "credential", "hashed-password");

    expect(await hasPassword(testDb, other.id)).toBe(false);
  });
});
