// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  createUnsubscribeToken,
  readUnsubscribeToken,
} from "@/lib/notifications/unsubscribe-token";

const SECRET = "u".repeat(40);
const OTHER_SECRET = "v".repeat(40);
const SAVED_SEARCH_ID = "7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02";

function flipLastCharacter(token: string): string {
  const last = token.at(-1) === "A" ? "B" : "A";
  return `${token.slice(0, -1)}${last}`;
}

describe("unsubscribe tokens", () => {
  it("reads back the saved search it was made for", () => {
    const token = createUnsubscribeToken(SECRET, SAVED_SEARCH_ID);

    expect(readUnsubscribeToken(SECRET, token)).toBe(SAVED_SEARCH_ID);
  });

  it("makes the same token for the same search, so a resent email is identical", () => {
    expect(createUnsubscribeToken(SECRET, SAVED_SEARCH_ID)).toBe(
      createUnsubscribeToken(SECRET, SAVED_SEARCH_ID),
    );
  });

  it("never shows the saved search ID in readable form", () => {
    const token = createUnsubscribeToken(SECRET, SAVED_SEARCH_ID);
    const hex = SAVED_SEARCH_ID.replaceAll("-", "");
    const decoded = Buffer.from(token, "base64url");

    expect(token).not.toContain(SAVED_SEARCH_ID);
    expect(token).not.toContain(hex);
    expect(decoded.toString("hex")).not.toContain(hex);
    expect(decoded.toString("utf8")).not.toContain(SAVED_SEARCH_ID);
  });

  it.each([
    ["a tampered token", (token: string) => flipLastCharacter(token), SECRET],
    ["another secret", (token: string) => token, OTHER_SECRET],
    ["malformed text", () => "not-a-token", SECRET],
    ["an empty token", () => "", SECRET],
  ])("rejects %s", (_case, change, secret) => {
    const token = change(createUnsubscribeToken(SECRET, SAVED_SEARCH_ID));

    expect(readUnsubscribeToken(secret, token)).toBeNull();
  });
});
