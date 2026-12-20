import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { accounts, sessions, users, verifications } from "../../../db/schema";
import { verificationEmail } from "../../../lib/email/templates";
import { captureDatabaseError, UNIQUE_VIOLATION } from "../db/database-error";
import { endConnection, testDb } from "../db";
import {
  AUTH_URL,
  cookiesFrom,
  createAuthHarness,
  EMAIL,
  EMAIL_FROM,
  emailedLink,
  NOW,
  PASSWORD,
  RESET_PAGE_URL,
  type AuthHarness,
} from "./auth-harness";
import { captureLogs } from "./capture-logs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UNTRUSTED_ORIGIN = "https://evil.example";

describe("accounts and sessions", () => {
  let harness: AuthHarness;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    harness = await createAuthHarness();
  });

  afterEach(async () => {
    await harness?.flush();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(endConnection);

  it("sends a verification email on sign-up and lets the user sign out and back in before verifying", async () => {
    const signedUp = await harness.signUp();

    expect(signedUp.status).toBe(200);
    expect(harness.sentEmails).toHaveLength(1);
    const link = emailedLink(harness.sentEmails[0]);
    expect(link.startsWith(`${AUTH_URL}/verify-email?`)).toBe(true);
    expect(harness.sentEmails[0]).toEqual({
      from: EMAIL_FROM,
      to: [EMAIL],
      ...verificationEmail(link),
    });

    const firstCookie = cookiesFrom(signedUp);
    const signedOut = await harness.post(
      "/sign-out",
      {},
      { cookie: firstCookie },
    );
    expect(signedOut.status).toBe(200);
    expect(await harness.sessionFor(firstCookie)).toBeNull();

    const signedIn = await harness.signIn();
    expect(signedIn.status).toBe(200);
    expect(await harness.sessionFor(cookiesFrom(signedIn))).toMatchObject({
      user: { email: EMAIL, emailVerified: false },
    });
  });

  it("stores no IP address or user agent on sessions", async () => {
    await harness.signUp();
    await harness.signIn();

    const stored = await testDb.select().from(sessions);

    expect(stored).toHaveLength(2);
    for (const session of stored) {
      expect(session).toMatchObject({ ipAddress: null, userAgent: null });
    }
  });

  it("rejects a second account for the same provider identity", async () => {
    const [first, second] = await testDb
      .insert(users)
      .values([
        { name: "First Candidate", email: EMAIL },
        { name: "Second Candidate", email: "second@example.com" },
      ])
      .returning();
    const identity = { providerId: "google", accountId: "google-subject-1" };
    await testDb.insert(accounts).values({ ...identity, userId: first.id });

    const error = await captureDatabaseError(
      testDb.insert(accounts).values({ ...identity, userId: second.id }),
    );

    expect(error.code).toBe(UNIQUE_VIOLATION);
  });

  it("uses UUIDs for every stored record", async () => {
    await harness.signUp();
    await harness.post("/request-password-reset", {
      email: EMAIL,
      redirectTo: RESET_PAGE_URL,
    });
    await harness.flush();

    for (const table of [users, sessions, accounts, verifications]) {
      const rows = await testDb.select().from(table);
      expect(rows).not.toHaveLength(0);
      for (const row of rows) expect(row.id).toMatch(UUID);
    }
  });

  it("sets only Secure, HttpOnly, SameSite=Lax cookies", async () => {
    const responses = [
      await harness.signUp(),
      await harness.signIn(),
      await harness.startGoogle(false),
    ];

    for (const response of responses) {
      const cookies = response.headers.getSetCookie();
      expect(cookies).not.toHaveLength(0);
      for (const cookie of cookies) {
        expect(cookie).toMatch(/;\s*Secure/i);
        expect(cookie).toMatch(/;\s*HttpOnly/i);
        expect(cookie).toMatch(/;\s*SameSite=Lax/i);
      }
    }
  });

  it.each([
    {
      attempt: "a cookie-bearing account deletion from an untrusted origin",
      path: "/delete-user",
      body: { password: PASSWORD },
      origin: UNTRUSTED_ORIGIN,
    },
    {
      attempt: "a reset link redirecting to an untrusted site",
      path: "/request-password-reset",
      body: { email: EMAIL, redirectTo: `${UNTRUSTED_ORIGIN}/reset` },
      origin: undefined,
    },
  ])("rejects $attempt", async ({ path, body, origin }) => {
    const cookie = cookiesFrom(await harness.signUp());

    const response = await harness.post(path, body, { cookie, origin });
    await harness.flush();

    expect(response.status).toBe(403);
    expect(await testDb.select().from(users)).toHaveLength(1);
    expect(harness.sentEmails).toHaveLength(1);
  });

  it("deletes the account with its sessions and sign-in records when the password is given", async () => {
    const cookie = cookiesFrom(await harness.signUp());

    const response = await harness.post(
      "/delete-user",
      { password: PASSWORD },
      { cookie },
    );

    expect(response.status).toBe(200);
    expect(await testDb.select().from(users)).toEqual([]);
    expect(await testDb.select().from(sessions)).toEqual([]);
    expect(await testDb.select().from(accounts)).toEqual([]);
  });

  it("does not let a signed-in user link another provider", async () => {
    const cookie = cookiesFrom(await harness.signUp());

    const response = await harness.post(
      "/link-social",
      { provider: "google", callbackURL: "/searches" },
      { cookie },
    );

    expect(response.status).toBe(404);
  });

  it("turns off Better Auth's own rate limiter", () => {
    expect(harness.auth.options).toMatchObject({
      rateLimit: { enabled: false },
    });
  });

  it("keeps the email address out of logs when someone signs up with it again", async () => {
    const logged = captureLogs();
    await harness.signUp();

    const duplicate = await harness.signUp();

    expect(duplicate.ok).toBe(false);
    expect(await testDb.select().from(users)).toHaveLength(1);
    expect(logged()).not.toContain(EMAIL);
  });
});
