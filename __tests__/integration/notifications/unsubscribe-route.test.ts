import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createUnsubscribeHandler } from "../../../lib/notifications/unsubscribe-route";
import { createUnsubscribeToken } from "../../../lib/notifications/unsubscribe-token";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import { eq } from "drizzle-orm";
import { users } from "../../../db/auth-schema";
import { createDigestUser } from "../db/digest-fixtures";
import { NOW } from "../db/search-run-fixtures";

const SECRET = "u".repeat(40);
const APP_URL = "https://buzzscout.example";
const UNKNOWN_USER_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";

async function digestsEnabledOf(userId: string) {
  const [user] = await testDb
    .select({ enabled: users.emailDigestsEnabled })
    .from(users)
    .where(eq(users.id, userId));
  return user?.enabled;
}

function handler() {
  return createUnsubscribeHandler({
    db: testDb,
    now: () => NOW,
    secret: SECRET,
    appUrl: APP_URL,
  });
}

function unsubscribe(token: string | null) {
  const url = new URL(`${APP_URL}/api/unsubscribe`);
  if (token !== null) url.searchParams.set("token", token);
  return handler()(new Request(url));
}

describe("GET /api/unsubscribe", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("turns off only that person's daily emails and redirects to the confirmation page", async () => {
    const user = await createDigestUser();
    const other = await createDigestUser();

    const response = await unsubscribe(createUnsubscribeToken(SECRET, user.id));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${APP_URL}/unsubscribed`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await digestsEnabledOf(user.id)).toBe(false);
    expect(await digestsEnabledOf(other.id)).toBe(true);
  });

  it("confirms again when the link is used twice or the account no longer exists", async () => {
    const user = await createDigestUser();
    const token = createUnsubscribeToken(SECRET, user.id);
    await unsubscribe(token);

    const again = await unsubscribe(token);
    const gone = await unsubscribe(
      createUnsubscribeToken(SECRET, UNKNOWN_USER_ID),
    );

    expect(again.headers.get("location")).toBe(`${APP_URL}/unsubscribed`);
    expect(gone.headers.get("location")).toBe(`${APP_URL}/unsubscribed`);
  });

  it("changes nothing for a missing, tampered or foreign token", async () => {
    const user = await createDigestUser();
    const token = createUnsubscribeToken(SECRET, user.id);
    const tampered = `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`;
    const foreign = createUnsubscribeToken("v".repeat(40), user.id);

    for (const candidate of [null, "", tampered, foreign]) {
      const response = await unsubscribe(candidate);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(
        `${APP_URL}/unsubscribed?error=invalid`,
      );
    }
    expect(await digestsEnabledOf(user.id)).toBe(true);
  });
});
