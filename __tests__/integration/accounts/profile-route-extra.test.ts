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
import { createProfileHandlers } from "../../../lib/accounts/profile-route";
import {
  BASE_URL,
  createAuthHarness,
  type AuthHarness,
} from "../auth/auth-harness";
import { createAuthenticator } from "../auth/authenticator";
import { captureLogs } from "../auth/capture-logs";
import { recordingDispatcher } from "../db/search-run-dispatchers";
import {
  createSignedInUsers,
  type SignedInUsers,
} from "../auth/signed-in-users";
import { emptyTables, endConnection, testDb } from "../db";
import { profilesOf } from "../db/onboarding-fixtures";
import {
  PROFILE_DETAILS,
  experiencesOf,
  seedProfileDetails,
} from "../db/profile-fixtures";
import { NOW } from "../db/search-run-fixtures";

const NUL = "\u0000";
const STORED_VERSION = 3;
const DATABASE_ERROR_TEXT = "connection refused by 10.0.0.5:5432";

const REJECT_PROFILE_WRITES = `
  CREATE OR REPLACE FUNCTION reject_profile_write() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'profile write rejected for %', NEW.user_id;
  END
  $$ LANGUAGE plpgsql;
  CREATE TRIGGER reject_profile_write BEFORE INSERT OR UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION reject_profile_write();
`;
const ACCEPT_PROFILE_WRITES =
  "DROP FUNCTION IF EXISTS reject_profile_write() CASCADE";

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().min(1),
    details: z
      .array(z.object({ field: z.string(), message: z.string() }))
      .optional(),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

type PutBody = Record<string, unknown>;

describe("/api/profile edge cases", () => {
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

  const authenticationFails = async (): Promise<never> => {
    throw new Error(DATABASE_ERROR_TEXT);
  };

  function handlers(
    authenticate: Parameters<typeof createProfileHandlers>[0]["authenticate"],
    db: Parameters<typeof createProfileHandlers>[0]["db"] = testDb,
  ) {
    return createProfileHandlers({
      db,
      now: () => NOW,
      dispatchSearchRun: recordingDispatcher().dispatchSearchRun,
      runTodaysMatch: async () => null,
      authenticate,
      trustedOrigin: BASE_URL,
    });
  }

  function read(
    headers: Headers,
    db?: Parameters<typeof createProfileHandlers>[0]["db"],
  ) {
    return handlers(authenticator.as(headers), db).GET(
      new Request(`${BASE_URL}/api/profile`, { headers }),
    );
  }

  function putRequest(body: PutBody) {
    return new Request(`${BASE_URL}/api/profile`, {
      method: "PUT",
      headers: new Headers({
        "content-type": "application/json",
        origin: BASE_URL,
      }),
      body: JSON.stringify(body),
    });
  }

  function update(headers: Headers, body: PutBody) {
    return handlers(authenticator.as(headers)).PUT(putRequest(body));
  }

  function putBody(overrides: PutBody = {}): PutBody {
    return {
      ...PROFILE_DETAILS,
      expectedVersion: STORED_VERSION,
      ...overrides,
    };
  }

  async function seedProfile(userId: string) {
    await seedProfileDetails(userId, {
      version: STORED_VERSION,
      onboardedAt: NOW,
    });
  }

  async function failure(response: Response, status: number) {
    expect(response.status).toBe(status);
    return errorSchema.parse(await response.json());
  }

  async function expectUnavailable(
    response: Response,
    logged: () => string,
    userId?: string,
  ) {
    const body = await failure(response, 503);
    expect(body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
    const text = JSON.stringify(body);
    expect(text).not.toContain(DATABASE_ERROR_TEXT);
    expect(text).not.toMatch(/rejected|sql|trigger|10\.0\.0\.5/i);
    expect(logged()).not.toContain(DATABASE_ERROR_TEXT);
    if (userId) {
      expect(text).not.toContain(userId);
      expect(logged()).not.toContain(userId);
    }
  }

  describe("NUL characters", () => {
    it.each([
      { field: "summary", body: { summary: `Payments${NUL}APIs` } },
      {
        field: "extraSkills.1",
        body: { extraSkills: ["Figma", `Post${NUL}gres`] },
      },
    ])(
      "answers 422 INVALID_FIELD naming $field and creates nothing when the first save has a NUL character",
      async ({ field, body }) => {
        const parsed = await failure(
          await update(
            users.userA.headers(),
            putBody({ ...body, expectedVersion: 0 }),
          ),
          422,
        );

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(parsed.error.details?.map((detail) => detail.field)).toContain(
          field,
        );
        expect(await profilesOf(users.userA.id)).toEqual([]);
      },
    );

    it.each([
      { field: "summary", body: { summary: `${NUL}Payments APIs` } },
      {
        field: "projects.0.description",
        body: {
          projects: [{ name: "Budget", description: `A${NUL}`, skills: [] }],
        },
      },
    ])(
      "answers 422 INVALID_FIELD naming $field and changes nothing when an update has a NUL character",
      async ({ field, body }) => {
        await seedProfile(users.userA.id);
        const before = await profilesOf(users.userA.id);

        const parsed = await failure(
          await update(users.userA.headers(), putBody(body)),
          422,
        );

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(parsed.error.details?.map((detail) => detail.field)).toContain(
          field,
        );
        expect(await profilesOf(users.userA.id)).toEqual(before);
      },
    );
  });

  describe("when authentication cannot reach the database", () => {
    it("answers GET with 503 DATABASE_UNAVAILABLE in the standard envelope and leaks no error text", async () => {
      const logged = captureLogs();

      const response = await handlers(authenticationFails).GET(
        new Request(`${BASE_URL}/api/profile`),
      );

      await expectUnavailable(response, logged);
    });

    it("answers PUT with 503 DATABASE_UNAVAILABLE in the standard envelope, leaks no error text and writes nothing", async () => {
      const logged = captureLogs();

      const response = await handlers(authenticationFails).PUT(
        putRequest(putBody({ expectedVersion: 0 })),
      );

      await expectUnavailable(response, logged);
      expect(await profilesOf(users.userA.id)).toEqual([]);
    });
  });

  describe("when the database fails", () => {
    it("answers GET with 503 DATABASE_UNAVAILABLE and leaks no error text", async () => {
      const { userA } = users;
      await seedProfile(userA.id);
      const logged = captureLogs();
      const failingDb = new Proxy(testDb, {
        get(target, property, receiver) {
          if (property === "select") {
            return () => {
              throw new Error(DATABASE_ERROR_TEXT);
            };
          }
          return Reflect.get(target, property, receiver);
        },
      });

      const response = await read(userA.headers(), failingDb);

      await expectUnavailable(response, logged, userA.id);
    });

    it("answers PUT with 503 DATABASE_UNAVAILABLE and creates nothing when the first save fails", async () => {
      const { userA } = users;
      const logged = captureLogs();
      await testDb.$client.query(REJECT_PROFILE_WRITES);
      try {
        const response = await update(
          userA.headers(),
          putBody({ expectedVersion: 0 }),
        );

        await expectUnavailable(response, logged, userA.id);
      } finally {
        await testDb.$client.query(ACCEPT_PROFILE_WRITES);
      }

      expect(await profilesOf(userA.id)).toEqual([]);
    });

    it("answers PUT with 503 DATABASE_UNAVAILABLE and keeps the stored profile when an update fails", async () => {
      const { userA } = users;
      await seedProfile(userA.id);
      const before = await profilesOf(userA.id);
      const logged = captureLogs();
      await testDb.$client.query(REJECT_PROFILE_WRITES);
      try {
        const response = await update(
          userA.headers(),
          putBody({ summary: "Should not be saved" }),
        );

        await expectUnavailable(response, logged, userA.id);
      } finally {
        await testDb.$client.query(ACCEPT_PROFILE_WRITES);
      }

      expect(await profilesOf(userA.id)).toEqual(before);
      expect(await experiencesOf(userA.id)).toHaveLength(2);
    });
  });

  it("lets exactly one of two simultaneous first saves create the profile and answers the other 409", async () => {
    const { userA } = users;

    const responses = await Promise.all([
      update(
        userA.headers(),
        putBody({ expectedVersion: 0, summary: "First" }),
      ),
      update(
        userA.headers(),
        putBody({ expectedVersion: 0, summary: "Second" }),
      ),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const loser = responses.find((response) => response.status === 409);
    if (!loser) throw new Error("Expected one save to be rejected");
    const body = await failure(loser, 409);
    expect(body.error.code).toBe("PROFILE_VERSION_CONFLICT");
    const rows = await profilesOf(userA.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].version).toBe(1);
  });
});
