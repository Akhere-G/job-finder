import { setTimeout as delay } from "node:timers/promises";
import { eq, sql } from "drizzle-orm";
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
import { sessions } from "../../../db/schema";
import { createSessionHelpers } from "../../../lib/auth/create-session-helpers";
import { endConnection, testDb } from "../db";
import {
  createAuthHarness,
  NOW,
  PASSWORD,
  type AuthHarness,
} from "./auth-harness";
import { captureLogs } from "./capture-logs";
import { createSignedInUsers, type SignedInUsers } from "./signed-in-users";

const REQUEST_ID = "request-1";
const REDIRECTED = "redirected";
const END_OF_DAY = "2027-01-31T23:59:59.999Z";
const START_OF_NEXT_DAY = "2027-02-01T00:00:00.000Z";
const FIRST_DAY = "2027-01-31";
const SECOND_DAY = "2027-02-01";
const AHEAD_OF_UTC = "Pacific/Kiritimati";
const BLOCKED = "blocked by the activity write";
const BLOCKED_AFTER_MS = 2000;
const PAST_THE_RENEWAL_AGE_MS = 2 * 24 * 60 * 60 * 1000;
const FORGED_COOKIE = "__Secure-better-auth.session_token=forged.signature";

const activityRowsSchema = z.array(
  z.object({ userId: z.string(), day: z.string() }),
);

const REJECT_ACTIVITY_WRITES = `
  CREATE OR REPLACE FUNCTION reject_activity_write() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'activity write rejected for % %',
      NEW.user_id, (SELECT email FROM users WHERE id = NEW.user_id);
  END
  $$ LANGUAGE plpgsql;
  CREATE TRIGGER reject_activity_write BEFORE INSERT ON user_activity_days
    FOR EACH ROW EXECUTE FUNCTION reject_activity_write();
`;
const ACCEPT_ACTIVITY_WRITES =
  "DROP FUNCTION IF EXISTS reject_activity_write() CASCADE";

type SessionHelpers = ReturnType<typeof createSessionHelpers>;
type Lookup = (helpers: SessionHelpers) => Promise<string | undefined>;

async function getUserId(helpers: SessionHelpers) {
  const user = await helpers.getUser();
  return user?.id;
}

async function requireUserId(helpers: SessionHelpers) {
  const user = await helpers.requireUser("/searches");
  return user.id;
}

async function requireApiUserId(helpers: SessionHelpers) {
  const result = await helpers.requireApiUser(REQUEST_ID);
  return result instanceof Response ? undefined : result.id;
}

const LOOKUPS: { name: string; lookup: Lookup }[] = [
  { name: "getUser", lookup: getUserId },
  { name: "requireUser", lookup: requireUserId },
  { name: "requireApiUser", lookup: requireApiUserId },
];

async function activityRows() {
  const result = await testDb.$client.query(
    `SELECT user_id::text AS "userId", day::text AS day
     FROM user_activity_days
     ORDER BY day, user_id`,
  );
  return activityRowsSchema.parse(result.rows);
}

function sessionExpiries(userId: string) {
  return testDb
    .select({ expiresAt: sessions.expiresAt })
    .from(sessions)
    .where(eq(sessions.userId, userId));
}

describe("session helpers", () => {
  let harness: AuthHarness;
  let users: SignedInUsers;
  let clock: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    clock = END_OF_DAY;
    harness = await createAuthHarness();
    users = await createSignedInUsers(harness);
  });

  afterEach(async () => {
    await harness?.flush();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(endConnection);

  function sessionRequest(headers: Headers) {
    const tasks: Promise<void>[] = [];
    const redirect = vi.fn((url: string): never => {
      throw new Error(`${REDIRECTED} to ${url}`);
    });
    const helpers = createSessionHelpers({
      auth: harness.auth,
      db: testDb,
      getHeaders: async () => headers,
      redirect,
      runInBackground: (task) => {
        tasks.push(task);
      },
      now: () => new Date(clock),
    });

    function settle() {
      return Promise.allSettled(tasks);
    }

    return { helpers, redirect, settle };
  }

  it.each(LOOKUPS)(
    "$name resolves the cookie's owner, ignoring a user ID sent by the client",
    async ({ lookup }) => {
      const { userA, userB } = users;
      const asA = sessionRequest(userA.headers({ "x-user-id": userB.id }));
      const asB = sessionRequest(userB.headers());

      expect(await lookup(asA.helpers)).toBe(userA.id);
      expect(await lookup(asB.helpers)).toBe(userB.id);
      expect(asA.redirect).not.toHaveBeenCalled();

      await asA.settle();
      await asB.settle();
    },
  );

  it("does not renew the session on a server-side lookup", async () => {
    const issued = await sessionExpiries(users.userA.id);
    expect(issued).toHaveLength(1);
    vi.setSystemTime(NOW + PAST_THE_RENEWAL_AGE_MS);
    const request = sessionRequest(users.userA.headers());

    expect(await getUserId(request.helpers)).toBe(users.userA.id);
    await request.settle();

    expect(await sessionExpiries(users.userA.id)).toEqual(issued);
  });

  const SIGNED_OUT_VISITORS: {
    visitor: string;
    headers: Record<string, string>;
  }[] = [
    { visitor: "no cookie", headers: {} },
    { visitor: "a forged session cookie", headers: { cookie: FORGED_COOKIE } },
  ];

  it.each(SIGNED_OUT_VISITORS)(
    "treats a request with $visitor as signed out and records nothing",
    async ({ headers }) => {
      const request = sessionRequest(
        new Headers({ ...headers, "x-user-id": users.userA.id }),
      );

      expect(await request.helpers.getUser()).toBeNull();
      await request.settle();

      expect(await activityRows()).toEqual([]);
    },
  );

  it("answers a signed-out API request with 401 in the API error envelope", async () => {
    const request = sessionRequest(new Headers());

    const result = await request.helpers.requireApiUser(REQUEST_ID);
    await request.settle();

    if (!(result instanceof Response)) throw new Error("Expected a response");
    expect(result.status).toBe(401);
    expect(result.headers.get("x-request-id")).toBe(REQUEST_ID);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toEqual({
      error: {
        code: "UNAUTHENTICATED",
        message: expect.stringMatching(/\S/),
      },
      meta: { requestId: REQUEST_ID },
    });
    expect(await activityRows()).toEqual([]);
  });

  it.each([
    {
      outcome: "with the page to return to",
      nextPath: "/searches?tab=active",
      destination: "/sign-in?next=%2Fsearches%3Ftab%3Dactive",
    },
    {
      outcome: "without an off-site return address",
      nextPath: "//evil.example",
      destination: "/sign-in",
    },
  ])(
    "redirects a signed-out page visitor to sign in $outcome",
    async ({ nextPath, destination }) => {
      const request = sessionRequest(new Headers());

      await expect(request.helpers.requireUser(nextPath)).rejects.toThrow(
        REDIRECTED,
      );
      await request.settle();

      expect(request.redirect).toHaveBeenCalledExactlyOnceWith(destination);
      expect(await activityRows()).toEqual([]);
    },
  );

  it.each(LOOKUPS)("$name records the user's activity", async ({ lookup }) => {
    const request = sessionRequest(users.userA.headers());

    await lookup(request.helpers);
    await request.settle();

    expect(await activityRows()).toEqual([
      { userId: users.userA.id, day: FIRST_DAY },
    ]);
  });

  it("records one row per user per UTC day, whatever the server's time zone", async () => {
    vi.stubEnv("TZ", AHEAD_OF_UTC);
    const logged = captureLogs();
    const { userA, userB } = users;
    const asA = sessionRequest(userA.headers());
    const asB = sessionRequest(userB.headers());

    await Promise.all([asA.helpers.getUser(), asA.helpers.getUser()]);
    await asA.settle();
    await asA.helpers.getUser();
    await asA.settle();

    expect(await activityRows()).toEqual([
      { userId: userA.id, day: FIRST_DAY },
    ]);

    clock = START_OF_NEXT_DAY;
    await asA.helpers.getUser();
    await asB.helpers.getUser();
    await asA.settle();
    await asB.settle();

    const rows = await activityRows();
    expect(rows).toHaveLength(3);
    expect(rows).toEqual(
      expect.arrayContaining([
        { userId: userA.id, day: FIRST_DAY },
        { userId: userA.id, day: SECOND_DAY },
        { userId: userB.id, day: SECOND_DAY },
      ]),
    );
    expect(logged()).toBe("");
  });

  it("returns the user without waiting for the activity write", async () => {
    const request = sessionRequest(users.userA.headers());

    await testDb.transaction(async (transaction) => {
      await transaction.execute(
        sql`LOCK TABLE user_activity_days IN ACCESS EXCLUSIVE MODE`,
      );

      const outcome = await Promise.race([
        getUserId(request.helpers),
        delay(BLOCKED_AFTER_MS, BLOCKED),
      ]);

      expect(outcome).toBe(users.userA.id);
    });
    await request.settle();

    expect(await activityRows()).toEqual([
      { userId: users.userA.id, day: FIRST_DAY },
    ]);
  });

  it("still returns the user when the activity write fails, without logging who they are", async () => {
    const logged = captureLogs();
    const request = sessionRequest(users.userA.headers());

    await testDb.$client.query(REJECT_ACTIVITY_WRITES);
    try {
      const userId = await getUserId(request.helpers);
      const outcomes = await request.settle();

      expect(userId).toBe(users.userA.id);
      expect(outcomes.map((outcome) => outcome.status)).toEqual(["fulfilled"]);
      expect(logged()).not.toContain(users.userA.id);
      expect(logged()).not.toContain(users.userA.email);
      expect(logged()).toContain("ACTIVITY_RECORD_FAILED");
      expect(logged()).toMatch(/"requestId":"[^"]+"/);
    } finally {
      await testDb.$client.query(ACCEPT_ACTIVITY_WRITES);
    }
    expect(await activityRows()).toEqual([]);
  });

  it("deletes a user's activity along with their account", async () => {
    const request = sessionRequest(users.userA.headers());
    await request.helpers.getUser();
    await request.settle();
    expect(await activityRows()).toHaveLength(1);

    const deleted = await harness.post(
      "/delete-user",
      { password: PASSWORD },
      { cookie: users.userA.cookie },
    );

    expect(deleted.status).toBe(200);
    expect(await activityRows()).toEqual([]);
  });
});
