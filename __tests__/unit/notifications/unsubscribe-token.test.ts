// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  createUnsubscribeToken,
  readUnsubscribeToken,
} from "@/lib/notifications/unsubscribe-token";

const SECRET = "u".repeat(40);
const OTHER_SECRET = "v".repeat(40);
const USER_ID = "7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02";

function flipLastCharacter(token: string): string {
  const last = token.at(-1) === "A" ? "B" : "A";
  return `${token.slice(0, -1)}${last}`;
}

const FIRST_VERSION_TOKEN = "AQ" + "A".repeat(58);

describe("unsubscribe tokens", () => {
  it("rejects a token of the earlier per-search version", () => {
    expect(readUnsubscribeToken(SECRET, FIRST_VERSION_TOKEN)).toBeNull();
  });

  it("reads back the person it was made for", () => {
    const token = createUnsubscribeToken(SECRET, USER_ID);

    expect(readUnsubscribeToken(SECRET, token)).toBe(USER_ID);
  });

  it("makes the same token for the same person, so a resent email is identical", () => {
    expect(createUnsubscribeToken(SECRET, USER_ID)).toBe(
      createUnsubscribeToken(SECRET, USER_ID),
    );
  });

  it("never shows the person ID in readable form", () => {
    const token = createUnsubscribeToken(SECRET, USER_ID);
    const hex = USER_ID.replaceAll("-", "");
    const decoded = Buffer.from(token, "base64url");

    expect(token).not.toContain(USER_ID);
    expect(token).not.toContain(hex);
    expect(decoded.toString("hex")).not.toContain(hex);
    expect(decoded.toString("utf8")).not.toContain(USER_ID);
  });

  it.each([
    ["a tampered token", (token: string) => flipLastCharacter(token), SECRET],
    ["another secret", (token: string) => token, OTHER_SECRET],
    ["malformed text", () => "not-a-token", SECRET],
    ["an empty token", () => "", SECRET],
  ])("rejects %s", (_case, change, secret) => {
    const token = change(createUnsubscribeToken(SECRET, USER_ID));

    expect(readUnsubscribeToken(secret, token)).toBeNull();
  });
});
