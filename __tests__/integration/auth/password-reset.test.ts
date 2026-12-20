import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  passwordResetEmail,
  verificationEmail,
} from "../../../lib/email/templates";
import { accounts } from "../../../db/schema";
import { endConnection, testDb } from "../db";
import {
  AUTH_URL,
  cookiesFrom,
  createAuthHarness,
  EMAIL,
  EMAIL_FROM,
  emailedLink,
  NOW,
  RESET_PAGE_URL,
  type AuthHarness,
} from "./auth-harness";
import { captureLogs } from "./capture-logs";

const NEW_PASSWORD = "replacement-battery-staple";
const ONE_HOUR_MS = 60 * 60 * 1000;
const UNKNOWN_EMAIL = "nobody@example.com";

describe("password reset and account emails", () => {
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

  async function requestReset() {
    await harness.post("/request-password-reset", {
      email: EMAIL,
      redirectTo: RESET_PAGE_URL,
    });
    await harness.flush();
    const email = harness.sentEmails[harness.sentEmails.length - 1];
    const link = emailedLink(email);
    const redirect = await harness.follow(link);
    const location = new URL(redirect.headers.get("location") ?? "");
    const token = location.searchParams.get("token") ?? "";
    return { email, link, location, token };
  }

  function resetPassword(token: string) {
    return harness.post("/reset-password", {
      token,
      newPassword: NEW_PASSWORD,
    });
  }

  it("emails a link that sets a new password once and revokes existing sessions", async () => {
    const oldCookie = cookiesFrom(await harness.signUp());

    const { email, link, location, token } = await requestReset();

    expect(link.startsWith(`${AUTH_URL}/reset-password/`)).toBe(true);
    expect(email).toEqual({
      from: EMAIL_FROM,
      to: [EMAIL],
      ...passwordResetEmail(link),
    });
    expect(`${location.origin}${location.pathname}`).toBe(RESET_PAGE_URL);
    expect((await resetPassword(token)).status).toBe(200);
    expect(await harness.sessionFor(oldCookie)).toBeNull();
    expect((await harness.signIn()).status).toBe(401);
    expect((await harness.signIn(NEW_PASSWORD)).status).toBe(200);

    const reused = await resetPassword(token);
    expect(reused.status).toBe(400);
    expect(await reused.json()).toMatchObject({ code: "INVALID_TOKEN" });
  });

  it("sends no reset email and creates no password for a Google-only account", async () => {
    await harness.signInWithGoogle(
      { email: EMAIL, email_verified: true },
      { requestSignUp: true },
    );

    const unknown = await harness.post("/request-password-reset", {
      email: UNKNOWN_EMAIL,
      redirectTo: RESET_PAGE_URL,
    });
    const googleOnly = await harness.post("/request-password-reset", {
      email: EMAIL,
      redirectTo: RESET_PAGE_URL,
    });
    await harness.flush();

    expect(googleOnly.status).toBe(unknown.status);
    expect(await googleOnly.text()).toBe(await unknown.text());
    expect(harness.sentEmails).toEqual([]);
    expect(await testDb.select().from(accounts)).toEqual([
      expect.objectContaining({ providerId: "google", password: null }),
    ]);
  });

  it("rejects a reset link after it has expired", async () => {
    await harness.signUp();
    const { token } = await requestReset();

    vi.setSystemTime(NOW + ONE_HOUR_MS + 1000);
    const expired = await resetPassword(token);

    expect(expired.status).toBe(400);
    expect(await expired.json()).toMatchObject({ code: "INVALID_TOKEN" });
    expect((await harness.signIn()).status).toBe(200);
  });

  it.each([
    {
      path: "/request-password-reset",
      extra: { redirectTo: RESET_PAGE_URL },
      template: passwordResetEmail,
    },
    {
      path: "/send-verification-email",
      extra: {},
      template: verificationEmail,
    },
  ])(
    "answers $path the same for known and unknown emails while the email provider stalls and fails",
    async ({ path, extra, template }) => {
      await harness.signUp();
      harness.sentEmails.length = 0;
      let failProvider: () => void = () => {};
      const stalled = new Promise<Response>((_resolve, reject) => {
        failProvider = () => reject(new Error("Provider unavailable"));
      });
      stalled.catch(() => {});
      harness.emailProvider.mockImplementation(() => stalled);
      const logged = captureLogs();

      const unknown = await harness.post(path, {
        email: UNKNOWN_EMAIL,
        ...extra,
      });
      const known = await harness.post(path, { email: EMAIL, ...extra });

      expect(unknown.status).toBe(200);
      expect(known.status).toBe(unknown.status);
      expect(await known.text()).toBe(await unknown.text());

      failProvider();
      await harness.flush();

      expect(harness.sentEmails).toHaveLength(1);
      const link = emailedLink(harness.sentEmails[0]);
      expect(harness.sentEmails[0]).toEqual({
        from: EMAIL_FROM,
        to: [EMAIL],
        ...template(link),
      });
      const url = new URL(link);
      const token =
        url.searchParams.get("token") ?? url.pathname.split("/").at(-1);
      expect(logged()).not.toContain(EMAIL);
      expect(logged()).not.toContain(token);
    },
  );
});
