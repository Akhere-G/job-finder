import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createUnsubscribeHandler } from "../../../lib/notifications/unsubscribe-route";
import { createUnsubscribeToken } from "../../../lib/notifications/unsubscribe-token";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import { createDigestSearch } from "../db/digest-fixtures";
import { findSavedSearch, NOW } from "../db/search-run-fixtures";

const SECRET = "u".repeat(40);
const APP_URL = "https://buzzscout.example";
const UNKNOWN_SEARCH_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";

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

  it("turns off only that search's alerts and redirects to the confirmation page", async () => {
    const search = await createDigestSearch();
    const other = await createDigestSearch({ userId: search.userId });

    const response = await unsubscribe(
      createUnsubscribeToken(SECRET, search.id),
    );

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${APP_URL}/unsubscribed`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await findSavedSearch(search.id))?.alertsEnabled).toBe(false);
    expect((await findSavedSearch(other.id))?.alertsEnabled).toBe(true);
  });

  it("confirms again when the link is used twice or the search no longer exists", async () => {
    const search = await createDigestSearch();
    const token = createUnsubscribeToken(SECRET, search.id);
    await unsubscribe(token);

    const again = await unsubscribe(token);
    const gone = await unsubscribe(
      createUnsubscribeToken(SECRET, UNKNOWN_SEARCH_ID),
    );

    expect(again.headers.get("location")).toBe(`${APP_URL}/unsubscribed`);
    expect(gone.headers.get("location")).toBe(`${APP_URL}/unsubscribed`);
  });

  it("changes nothing for a missing, tampered or foreign token", async () => {
    const search = await createDigestSearch();
    const token = createUnsubscribeToken(SECRET, search.id);
    const tampered = `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`;
    const foreign = createUnsubscribeToken(
      "v".repeat(40),
      search.id,
    );

    for (const candidate of [null, "", tampered, foreign]) {
      const response = await unsubscribe(candidate);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(
        `${APP_URL}/unsubscribed?error=invalid`,
      );
    }
    expect((await findSavedSearch(search.id))?.alertsEnabled).toBe(true);
  });
});
