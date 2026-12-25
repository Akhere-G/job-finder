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
import { profiles } from "../../../db/profile-schema";
import { createOnboardingHandler } from "../../../lib/accounts/onboarding-route";
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { criteriaHash } from "../../../lib/searches/criteria-hash";
import {
  BASE_URL,
  createAuthHarness,
  type AuthHarness,
} from "../auth/auth-harness";
import { captureLogs } from "../auth/capture-logs";
import { createAuthenticator } from "../auth/authenticator";
import {
  createSignedInUsers,
  type SignedInUsers,
} from "../auth/signed-in-users";
import { emptyTables, endConnection, testDb } from "../db";
import {
  CRITERIA_INPUT,
  DEFAULT_NAME,
  PROFILE_INPUT,
  allRuns,
  profilesOf,
  savedSearchesOf,
} from "../db/onboarding-fixtures";
import {
  NOW,
  createFreshBoard,
  createJob,
  findMatchesOf,
} from "../db/search-run-fixtures";
import { executingDispatcher } from "../db/search-run-dispatchers";

const KEY = "onboarding-key-1";
const OTHER_KEY = "onboarding-key-2";
const OVERSIZE_SUMMARY_LENGTH = 9000;
const MAX_KEY_LENGTH = 200;
const MAX_SUMMARY_LENGTH = 1000;
const MAX_PROFILE_SKILLS = 30;
const EVIL_ORIGIN = "https://evil.example";

const REJECT_SAVED_SEARCHES = `
  CREATE OR REPLACE FUNCTION reject_saved_search() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'saved search rejected for %', NEW.user_id;
  END
  $$ LANGUAGE plpgsql;
  CREATE TRIGGER reject_saved_search BEFORE INSERT ON saved_searches
    FOR EACH ROW EXECUTE FUNCTION reject_saved_search();
`;
const ACCEPT_SAVED_SEARCHES =
  "DROP FUNCTION IF EXISTS reject_saved_search() CASCADE";
const REJECT_MATCHES = `
  CREATE OR REPLACE FUNCTION reject_match() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'match rejected';
  END
  $$ LANGUAGE plpgsql;
  CREATE TRIGGER reject_match BEFORE INSERT ON job_matches
    FOR EACH ROW EXECUTE FUNCTION reject_match();
`;
const ACCEPT_MATCHES = "DROP FUNCTION IF EXISTS reject_match() CASCADE";

const responseSchema = z.object({
  data: z.object({
    profile: z.object({
      summary: z.string().nullable(),
      skills: z.array(z.string()),
      yearsExperience: z.number().nullable(),
      version: z.number(),
      onboardedAt: z.string(),
    }),
    savedSearch: z.object({
      id: z.uuid(),
      name: z.string(),
      status: z.string(),
      criteria: z.unknown(),
      criteriaHash: z.string(),
      criteriaVersion: z.number(),
      alertsEnabled: z.boolean(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
    searchRun: z.object({
      id: z.uuid(),
      status: z.string(),
      trigger: z.string(),
      criteriaVersion: z.number(),
      requestedAt: z.string(),
      completedAt: z.string().nullable(),
      resultCount: z.number().nullable(),
      partialCoverage: z.boolean(),
      errorCode: z.string().nullable(),
    }),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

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

type Body = Record<string, unknown>;
type RequestOptions = {
  key?: string | null;
  origin?: string | null;
  rawBody?: string;
};

const PRODUCT_EVENT_LINE = /\{"event":"onboarding_completed"[^}]*\}/;

describe("POST /api/onboarding", () => {
  let harness: AuthHarness;
  let users: SignedInUsers;
  let authenticator: ReturnType<typeof createAuthenticator>;

  beforeEach(async () => {
    await emptyTables();
    harness = await createAuthHarness();
    users = await createSignedInUsers(harness);
    authenticator = createAuthenticator(harness, () => NOW);
    const board = await createFreshBoard();
    await createJob(board.id);
  });

  afterEach(async () => {
    await authenticator.settle();
    await harness.flush();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(endConnection);

  function handlerAs(headers: Headers) {
    return createOnboardingHandler({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: executingDispatcher().dispatchSearchRun,
      authenticate: authenticator.as(headers),
      trustedOrigin: BASE_URL,
    });
  }

  function post(
    handler: (request: Request) => Promise<Response>,
    body: unknown,
    { key = KEY, origin = BASE_URL, rawBody }: RequestOptions = {},
  ) {
    const headers = new Headers({ "content-type": "application/json" });
    if (key !== null) headers.set("idempotency-key", key);
    if (origin !== null) headers.set("origin", origin);
    return handler(
      new Request(`${BASE_URL}/api/onboarding`, {
        method: "POST",
        headers,
        body: rawBody ?? JSON.stringify(body),
      }),
    );
  }

  function onboard(
    user: SignedInUsers["userA"],
    body: unknown = { criteria: CRITERIA_INPUT, profile: PROFILE_INPUT },
    options?: RequestOptions,
  ) {
    return post(handlerAs(user.headers()), body, options);
  }

  async function created(response: Response) {
    expect(response.status).toBe(201);
    return responseSchema.parse(await response.json());
  }

  async function failure(response: Response, status: number) {
    expect(response.status).toBe(status);
    return errorSchema.parse(await response.json());
  }

  async function expectNothingCreated(userId: string) {
    expect(await profilesOf(userId)).toEqual([]);
    expect(await savedSearchesOf(userId)).toEqual([]);
    expect(await allRuns()).toEqual([]);
  }

  it("creates the profile, the first saved search and its first run, and returns them", async () => {
    const { userA } = users;

    const response = await onboard(userA);
    const body = await created(response);

    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
    const canonical = canonicaliseCriteria(CRITERIA_INPUT);
    expect(body.data.profile).toEqual({
      summary: PROFILE_INPUT.summary,
      skills: PROFILE_INPUT.skills,
      yearsExperience: PROFILE_INPUT.yearsExperience,
      version: 1,
      onboardedAt: NOW.toISOString(),
    });
    expect(body.data.savedSearch).toEqual({
      id: expect.any(String),
      name: DEFAULT_NAME,
      status: "active",
      criteria: canonical,
      criteriaHash: criteriaHash(canonical),
      criteriaVersion: 1,
      alertsEnabled: false,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(body.data.searchRun).toMatchObject({
      status: "complete",
      trigger: "created",
      criteriaVersion: 1,
      requestedAt: NOW.toISOString(),
      partialCoverage: false,
      errorCode: null,
    });
    const text = JSON.stringify(body);
    expect(text).not.toContain(userA.id);
    expect(text).not.toContain(userA.email);
  });

  it("stores the rows for the signed-in user and the matches from the in-process run", async () => {
    const { userA, userB } = users;

    const body = await created(await onboard(userA));

    const [profile] = await profilesOf(userA.id);
    expect(profile).toMatchObject({
      summary: PROFILE_INPUT.summary,
      skills: PROFILE_INPUT.skills,
      yearsExperience: PROFILE_INPUT.yearsExperience,
      onboardedAt: NOW,
    });
    const [savedSearch] = await savedSearchesOf(userA.id);
    expect(savedSearch).toMatchObject({
      id: body.data.savedSearch.id,
      name: DEFAULT_NAME,
      status: "active",
      criteriaVersion: 1,
      latestSearchRunId: body.data.searchRun.id,
    });
    const runs = await allRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      id: body.data.searchRun.id,
      savedSearchId: savedSearch.id,
      trigger: "created",
      idempotencyKey: `onboarding:${userA.id}:${KEY}`,
    });
    const matches = await findMatchesOf(runs[0].id);
    expect(matches).toHaveLength(1);
    expect(body.data.searchRun.resultCount).toBe(1);
    expect(await profilesOf(userB.id)).toEqual([]);
    expect(await savedSearchesOf(userB.id)).toEqual([]);
  });

  it("accepts null optional criteria and profile fields as in the API specification", async () => {
    const body = await created(
      await onboard(users.userA, {
        criteria: {
          ...CRITERIA_INPUT,
          yearsExperience: null,
          minSalary: null,
          salaryPeriod: null,
          salaryCurrency: null,
          skills: [],
        },
        profile: { summary: null, skills: [], yearsExperience: null },
      }),
    );

    expect(body.data.profile).toMatchObject({
      summary: null,
      skills: [],
      yearsExperience: null,
    });
    expect(body.data.savedSearch.criteria).toMatchObject({
      minSalary: null,
      salaryPeriod: null,
      salaryCurrency: null,
      skills: [],
    });
  });

  it("stores text that looks like SQL as plain text", async () => {
    const role = "'; DROP TABLE profiles; --";

    const body = await created(
      await onboard(users.userA, {
        criteria: { ...CRITERIA_INPUT, roles: [{ title: role }] },
        profile: { ...PROFILE_INPUT, summary: role },
      }),
    );

    expect(body.data.savedSearch.name).toContain(role);
    expect(body.data.profile.summary).toBe(role);
    expect(await profilesOf(users.userA.id)).toHaveLength(1);
  });

  it("completes a profile that exists without an onboarding date instead of creating a second one", async () => {
    const { userA } = users;
    await testDb.insert(profiles).values({
      userId: userA.id,
      summary: "Old summary",
      skills: ["Old"],
    });

    const body = await created(await onboard(userA));

    const rows = await profilesOf(userA.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      summary: PROFILE_INPUT.summary,
      skills: PROFILE_INPUT.skills,
      onboardedAt: NOW,
    });
    expect(body.data.profile.onboardedAt).toBe(NOW.toISOString());
    expect(await savedSearchesOf(userA.id)).toHaveLength(1);
  });

  it("still answers 201 with a failed run when the matching itself fails", async () => {
    const logged = captureLogs();
    await testDb.$client.query(REJECT_MATCHES);
    let body: z.infer<typeof responseSchema>;
    try {
      body = await created(await onboard(users.userA));
    } finally {
      await testDb.$client.query(ACCEPT_MATCHES);
    }

    expect(body.data.searchRun.status).toBe("failed");
    expect(body.data.searchRun.errorCode).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(await profilesOf(users.userA.id)).toHaveLength(1);
    expect(await savedSearchesOf(users.userA.id)).toHaveLength(1);
    const failureLogs = logged().replace(PRODUCT_EVENT_LINE, "");
    expect(failureLogs).not.toContain(users.userA.id);
  });

  it("answers 409 ONBOARDING_COMPLETE for a new key and creates and changes nothing", async () => {
    const { userA } = users;
    await created(await onboard(userA));
    const before = {
      profiles: await profilesOf(userA.id),
      savedSearches: await savedSearchesOf(userA.id),
      runs: await allRuns(),
    };

    const response = await onboard(
      userA,
      {
        criteria: { ...CRITERIA_INPUT, roles: [{ title: "Data Engineer" }] },
        profile: { ...PROFILE_INPUT, summary: "A different summary" },
      },
      { key: OTHER_KEY },
    );

    const body = await failure(response, 409);
    expect(body.error.code).toBe("ONBOARDING_COMPLETE");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect({
      profiles: await profilesOf(userA.id),
      savedSearches: await savedSearchesOf(userA.id),
      runs: await allRuns(),
    }).toEqual(before);
  });

  it("returns the original result when the same key is replayed, even after onboarding is complete, and creates nothing", async () => {
    const { userA } = users;
    const first = await created(await onboard(userA));

    const replay = await created(await onboard(userA));

    expect(replay.data.profile).toEqual(first.data.profile);
    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    expect(await profilesOf(userA.id)).toHaveLength(1);
    expect(await savedSearchesOf(userA.id)).toHaveLength(1);
    expect(await allRuns()).toHaveLength(1);
  });

  it("answers 409 IDEMPOTENCY_KEY_REUSED when the key comes back with different criteria", async () => {
    const { userA } = users;
    const first = await created(await onboard(userA));

    const reuse = await onboard(userA, {
      criteria: { ...CRITERIA_INPUT, roles: [{ title: "Data Engineer" }] },
      profile: PROFILE_INPUT,
    });

    const body = await failure(reuse, 409);
    expect(body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    const searches = await savedSearchesOf(userA.id);
    expect(searches).toHaveLength(1);
    expect(searches[0].id).toBe(first.data.savedSearch.id);
    expect(await allRuns()).toHaveLength(1);
  });

  it("gives another user who sends the same key their own independent result", async () => {
    const { userA, userB } = users;

    const asA = await created(await onboard(userA));
    const asB = await created(await onboard(userB));

    expect(asB.data.savedSearch.id).not.toBe(asA.data.savedSearch.id);
    expect(asB.data.searchRun.id).not.toBe(asA.data.searchRun.id);
    expect(await savedSearchesOf(userA.id)).toHaveLength(1);
    expect(await savedSearchesOf(userB.id)).toHaveLength(1);
    expect(await allRuns()).toHaveLength(2);
  });

  it("creates one set of rows and answers both with the same result when the same request arrives twice at once", async () => {
    const { userA } = users;

    const [first, second] = await Promise.all([
      onboard(userA).then(created),
      onboard(userA).then(created),
    ]);

    expect(second.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(second.data.searchRun.id).toBe(first.data.searchRun.id);
    expect(await profilesOf(userA.id)).toHaveLength(1);
    expect(await savedSearchesOf(userA.id)).toHaveLength(1);
    expect(await allRuns()).toHaveLength(1);
  });

  it("answers 503 and persists nothing when the transaction fails, and succeeds on a retry with the same key", async () => {
    const { userA } = users;
    const logged = captureLogs();
    await testDb.$client.query(REJECT_SAVED_SEARCHES);
    try {
      const response = await onboard(userA);

      const body = await failure(response, 503);
      expect(body.error.code).toBe("DATABASE_UNAVAILABLE");
      expect(body.error.message).not.toMatch(
        /saved search rejected|sql|trigger/i,
      );
      expect(JSON.stringify(body)).not.toContain(userA.id);
      expect(logged()).not.toContain(userA.id);
      expect(logged()).not.toContain(userA.email);
      await expectNothingCreated(userA.id);
    } finally {
      await testDb.$client.query(ACCEPT_SAVED_SEARCHES);
    }

    const retry = await created(await onboard(userA));

    expect(retry.data.profile.onboardedAt).toBe(NOW.toISOString());
    expect(await savedSearchesOf(userA.id)).toHaveLength(1);
  });

  const INVALID_BODIES: { problem: string; body: Body; field: string }[] = [
    {
      problem: "no profile",
      body: { criteria: CRITERIA_INPUT },
      field: "profile",
    },
    {
      problem: "no criteria",
      body: { profile: PROFILE_INPUT },
      field: "criteria",
    },
    {
      problem: "no role",
      body: {
        criteria: { ...CRITERIA_INPUT, roles: [] },
        profile: PROFILE_INPUT,
      },
      field: "roles",
    },
    {
      problem: "a salary without a period",
      body: {
        criteria: { ...CRITERIA_INPUT, minSalary: 65000 },
        profile: PROFILE_INPUT,
      },
      field: "salaryPeriod",
    },
    {
      problem: "a summary over 1000 characters",
      body: {
        criteria: CRITERIA_INPUT,
        profile: {
          ...PROFILE_INPUT,
          summary: "s".repeat(MAX_SUMMARY_LENGTH + 1),
        },
      },
      field: "summary",
    },
    {
      problem: "more than 30 skills",
      body: {
        criteria: CRITERIA_INPUT,
        profile: {
          ...PROFILE_INPUT,
          skills: Array.from(
            { length: MAX_PROFILE_SKILLS + 1 },
            (_, index) => `skill ${index}`,
          ),
        },
      },
      field: "skills",
    },
    {
      problem: "years of experience over 50",
      body: {
        criteria: CRITERIA_INPUT,
        profile: { ...PROFILE_INPUT, yearsExperience: 51 },
      },
      field: "yearsExperience",
    },
  ];

  it.each(INVALID_BODIES)(
    "answers 422 INVALID_FIELD naming the field for $problem and creates nothing",
    async ({ body, field }) => {
      const response = await onboard(users.userA, body);

      const parsed = await failure(response, 422);
      expect(parsed.error.code).toBe("INVALID_FIELD");
      expect(parsed.error.details?.map((detail) => detail.field)).toEqual(
        expect.arrayContaining([expect.stringContaining(field)]),
      );
      await expectNothingCreated(users.userA.id);
    },
  );

  const UNKNOWN_KEYS: { where: string; body: Body }[] = [
    {
      where: "the body",
      body: {
        criteria: CRITERIA_INPUT,
        profile: PROFILE_INPUT,
        userId: "00000000-0000-4000-8000-000000000001",
      },
    },
    {
      where: "the profile",
      body: {
        criteria: CRITERIA_INPUT,
        profile: { ...PROFILE_INPUT, onboardedAt: NOW.toISOString() },
      },
    },
    {
      where: "the criteria",
      body: {
        criteria: { ...CRITERIA_INPUT, status: "paused" },
        profile: PROFILE_INPUT,
      },
    },
  ];

  it.each(UNKNOWN_KEYS)(
    "answers 422 for an unknown key in $where and creates nothing",
    async ({ body }) => {
      const parsed = await failure(await onboard(users.userA, body), 422);

      expect(parsed.error.code).toBe("INVALID_FIELD");
      await expectNothingCreated(users.userA.id);
    },
  );

  const BAD_KEYS: { problem: string; key: string | null }[] = [
    { problem: "missing", key: null },
    { problem: "blank", key: "   " },
    { problem: "over 200 characters", key: "k".repeat(MAX_KEY_LENGTH + 1) },
  ];

  it.each(BAD_KEYS)(
    "answers 422 for an Idempotency-Key that is $problem",
    async ({ key }) => {
      const parsed = await failure(
        await onboard(users.userA, undefined, { key }),
        422,
      );

      expect(parsed.error.code).toBe("INVALID_FIELD");
      expect(parsed.error.details).toEqual([
        { field: "Idempotency-Key", message: expect.any(String) },
      ]);
      await expectNothingCreated(users.userA.id);
    },
  );

  it("answers 400 INVALID_JSON for a body that is not JSON", async () => {
    const parsed = await failure(
      await onboard(users.userA, undefined, { rawBody: "{not json" }),
      400,
    );

    expect(parsed.error.code).toBe("INVALID_JSON");
    await expectNothingCreated(users.userA.id);
  });

  it("answers 413 PAYLOAD_TOO_LARGE for a body over 8 KB", async () => {
    const parsed = await failure(
      await onboard(users.userA, {
        criteria: CRITERIA_INPUT,
        profile: {
          ...PROFILE_INPUT,
          summary: "s".repeat(OVERSIZE_SUMMARY_LENGTH),
        },
      }),
      413,
    );

    expect(parsed.error.code).toBe("PAYLOAD_TOO_LARGE");
    await expectNothingCreated(users.userA.id);
  });

  it.each([
    {
      sender: "a signed-out visitor",
      headers: () => new Headers({ origin: BASE_URL }),
    },
    {
      sender: "a forged session cookie",
      headers: () =>
        new Headers({
          origin: BASE_URL,
          cookie: "__Secure-better-auth.session_token=forged.signature",
        }),
    },
  ])(
    "answers 401 UNAUTHENTICATED for $sender and creates nothing",
    async ({ headers }) => {
      const response = await post(handlerAs(headers()), {
        criteria: CRITERIA_INPUT,
        profile: PROFILE_INPUT,
      });

      const body = await failure(response, 401);
      expect(body.error.code).toBe("UNAUTHENTICATED");
      expect(await allRuns()).toEqual([]);
      expect(await profilesOf(users.userA.id)).toEqual([]);
    },
  );

  it.each([
    { origin: EVIL_ORIGIN, description: "a different site" },
    { origin: null, description: "no origin header" },
  ])(
    "answers 403 INVALID_ORIGIN for a request from $description and creates nothing",
    async ({ origin }) => {
      const parsed = await failure(
        await onboard(users.userA, undefined, { origin }),
        403,
      );

      expect(parsed.error.code).toBe("INVALID_ORIGIN");
      await expectNothingCreated(users.userA.id);
    },
  );
});
