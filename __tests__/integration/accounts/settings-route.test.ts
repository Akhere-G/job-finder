import { eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import * as z from "zod";
import { users as usersTable } from "../../../db/auth-schema";
import { createSettingsHandlers } from "../../../lib/accounts/settings-route";
import {
  BASE_URL,
  createAuthHarness,
  type AuthHarness,
} from "../auth/auth-harness";
import { createAuthenticator } from "../auth/authenticator";
import {
  createSignedInUsers,
  type SignedInUsers,
} from "../auth/signed-in-users";
import { emptyTables, endConnection, testDb } from "../db";
import { NOW } from "../db/search-run-fixtures";

const EVIL_ORIGIN = "https://evil.example";
const SETTINGS_URL = `${BASE_URL}/api/settings`;

const settingsSchema = z.object({
  data: z.strictObject({
    settings: z.strictObject({
      emailDigestsEnabled: z.boolean(),
      emailVerified: z.boolean(),
    }),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});
const errorSchema = z.object({
  error: z.object({ code: z.string() }),
});

describe("/api/settings", () => {
  let harness: AuthHarness;
  let users: SignedInUsers;
  let authenticator: ReturnType<typeof createAuthenticator>;

  beforeEach(async () => {
    await emptyTables();
    harness = await createAuthHarness();
    users = await createSignedInUsers(harness);
    authenticator = createAuthenticator(harness, () => NOW);
  });

  afterEach(async () => {
    await authenticator.settle();
    await harness.flush();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(endConnection);

  function handlersFor(headers: Headers) {
    return createSettingsHandlers({
      db: testDb,
      now: () => NOW,
      authenticate: authenticator.as(headers),
      trustedOrigin: BASE_URL,
    });
  }

  function patch(headers: Headers, body: unknown, origin = BASE_URL) {
    return handlersFor(headers).PATCH(
      new Request(SETTINGS_URL, {
        method: "PATCH",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  }

  async function setUser(
    userId: string,
    values: Partial<typeof usersTable.$inferInsert>,
  ) {
    await testDb
      .update(usersTable)
      .set(values)
      .where(eq(usersTable.id, userId));
  }

  async function digestsEnabledOf(userId: string) {
    const [row] = await testDb
      .select({ enabled: usersTable.emailDigestsEnabled })
      .from(usersTable)
      .where(eq(usersTable.id, userId));
    return row?.enabled;
  }

  it("reads the caller's digest setting and whether their email is verified", async () => {
    await setUser(users.userA.id, { emailVerified: true });
    const response = await handlersFor(users.userA.headers()).GET(
      new Request(SETTINGS_URL, { headers: users.userA.headers() }),
    );

    expect(response.status).toBe(200);
    expect(settingsSchema.parse(await response.json()).data.settings).toEqual({
      emailDigestsEnabled: false,
      emailVerified: true,
    });
  });

  it("turns digests on for a verified email and off again, leaving other users alone", async () => {
    await setUser(users.userA.id, { emailVerified: true });

    const on = await patch(users.userA.headers(), {
      emailDigestsEnabled: true,
    });
    expect(on.status).toBe(200);
    expect(
      settingsSchema.parse(await on.json()).data.settings.emailDigestsEnabled,
    ).toBe(true);
    expect(await digestsEnabledOf(users.userA.id)).toBe(true);
    expect(await digestsEnabledOf(users.userB.id)).toBe(false);

    const off = await patch(users.userA.headers(), {
      emailDigestsEnabled: false,
    });
    expect(off.status).toBe(200);
    expect(await digestsEnabledOf(users.userA.id)).toBe(false);
  });

  it("answers 409 EMAIL_NOT_VERIFIED when enabling digests without a verified email", async () => {
    await setUser(users.userA.id, { emailVerified: false });

    const response = await patch(users.userA.headers(), {
      emailDigestsEnabled: true,
    });

    expect(response.status).toBe(409);
    expect(errorSchema.parse(await response.json()).error.code).toBe(
      "EMAIL_NOT_VERIFIED",
    );
    expect(await digestsEnabledOf(users.userA.id)).toBe(false);
  });

  it("lets an unverified person turn digests off", async () => {
    await setUser(users.userA.id, {
      emailVerified: false,
      emailDigestsEnabled: true,
    });

    const response = await patch(users.userA.headers(), {
      emailDigestsEnabled: false,
    });

    expect(response.status).toBe(200);
    expect(await digestsEnabledOf(users.userA.id)).toBe(false);
  });

  it("rejects a cross-site change, a signed-out caller and an unknown field", async () => {
    await setUser(users.userA.id, { emailVerified: true });

    const crossSite = await patch(
      users.userA.headers(),
      { emailDigestsEnabled: true },
      EVIL_ORIGIN,
    );
    const signedOut = await patch(new Headers({ origin: BASE_URL }), {
      emailDigestsEnabled: true,
    });
    const unknown = await patch(users.userA.headers(), {
      emailDigestsEnabled: true,
      email: "x@example.com",
    });

    expect(crossSite.status).toBe(403);
    expect(signedOut.status).toBe(401);
    expect(unknown.status).toBe(422);
    expect(await digestsEnabledOf(users.userA.id)).toBe(false);
  });
});
