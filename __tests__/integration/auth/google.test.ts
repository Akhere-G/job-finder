import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { accounts, sessions, users } from "../../../db/schema";
import { endConnection, testDb } from "../db";
import {
  cookiesFrom,
  createAuthHarness,
  EMAIL,
  emailedLink,
  NOW,
  type AuthHarness,
} from "./auth-harness";

const PROFILE = { email: EMAIL, email_verified: true };

describe("Google sign-in", () => {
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

  async function providerIds() {
    const stored = await testDb.select().from(accounts);
    return stored.map((account) => account.providerId).sort();
  }

  it("does not create an account unless sign-up was requested", async () => {
    const { response, location } = await harness.signInWithGoogle(PROFILE);

    expect(location.pathname).toBe("/sign-in");
    expect(location.searchParams.get("error")).toBeTruthy();
    expect(cookiesFrom(response)).not.toContain("session_token");
    expect(await testDb.select().from(users)).toEqual([]);
    expect(await testDb.select().from(accounts)).toEqual([]);
  });

  it("creates a user with no password and an anonymous session when sign-up was requested", async () => {
    const { response, location } = await harness.signInWithGoogle(PROFILE, {
      requestSignUp: true,
    });

    expect(location.pathname).toBe("/searches");
    expect(await harness.sessionFor(cookiesFrom(response))).toMatchObject({
      user: { email: EMAIL, emailVerified: true },
    });
    expect(await testDb.select().from(accounts)).toEqual([
      expect.objectContaining({ providerId: "google", password: null }),
    ]);
    expect(await testDb.select().from(sessions)).toEqual([
      expect.objectContaining({ ipAddress: null, userAgent: null }),
    ]);
  });

  it("links into a password account whose email is verified", async () => {
    await harness.signUp();
    await harness.follow(emailedLink(harness.sentEmails[0]));

    const { response, location } = await harness.signInWithGoogle(PROFILE);

    expect(location.pathname).toBe("/searches");
    expect(cookiesFrom(response)).toContain("session_token");
    expect(await testDb.select().from(users)).toHaveLength(1);
    expect(await providerIds()).toEqual(["credential", "google"]);
  });

  it.each([false, true])(
    "refuses to link into an unverified password account when requestSignUp is %s",
    async (requestSignUp) => {
      await harness.signUp();
      const { GOOGLE_LINK_REFUSAL } =
        await import("../../../lib/auth/messages");

      const { response, location } = await harness.signInWithGoogle(PROFILE, {
        requestSignUp,
      });

      expect(GOOGLE_LINK_REFUSAL).toEqual({
        code: "account_not_linked",
        message: "Sign in with your password or reset it.",
      });
      expect(location.pathname).toBe("/sign-in");
      expect(location.searchParams.get("error")).toBe(GOOGLE_LINK_REFUSAL.code);
      expect(cookiesFrom(response)).not.toContain("session_token");
      expect(await providerIds()).toEqual(["credential"]);
      expect(await testDb.select().from(sessions)).toHaveLength(1);
      expect(await testDb.select().from(users)).toEqual([
        expect.objectContaining({ emailVerified: false }),
      ]);
    },
  );
});
