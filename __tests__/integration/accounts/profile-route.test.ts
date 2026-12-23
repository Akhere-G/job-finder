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
import { createProfileHandlers } from "../../../lib/accounts/profile-route";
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
import {
  allRuns,
  profilesOf,
  savedSearchesOf,
} from "../db/onboarding-fixtures";
import { recordingDispatcher } from "../db/search-run-dispatchers";
import { NOW, createSavedSearch } from "../db/search-run-fixtures";

const EVIL_ORIGIN = "https://evil.example";
const STORED_VERSION = 3;
const OVERSIZE_SUMMARY_LENGTH = 9000;
const MAX_SUMMARY_LENGTH = 1000;
const MAX_SKILLS = 30;
const MAX_SKILL_LENGTH = 40;
const MAX_YEARS = 50;
const ONBOARDED_AT = new Date("2026-12-01T09:00:00.000Z");

const STORED = {
  summary: "Backend engineer working on payments APIs",
  skills: ["TypeScript", "PostgreSQL"],
  yearsExperience: 4,
};

const profileShape = z.strictObject({
  summary: z.string().nullable(),
  skills: z.array(z.string()),
  yearsExperience: z.number().nullable(),
  version: z.number(),
  onboardedAt: z.string().nullable(),
});

const profileSchema = z.object({
  data: z.strictObject({
    profile: profileShape,
    searchRunIds: z.array(z.uuid()).optional(),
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

type PutBody = Record<string, unknown>;
type Dispatcher = ReturnType<typeof recordingDispatcher>;
type PutOptions = {
  origin?: string | null;
  rawBody?: string;
  dispatcher?: Dispatcher;
};

describe("/api/profile", () => {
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

  function handlersFor(
    headers: Headers,
    dispatcher: Dispatcher = recordingDispatcher(),
  ) {
    return createProfileHandlers({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: dispatcher.dispatchSearchRun,
      authenticate: authenticator.as(headers),
      trustedOrigin: BASE_URL,
    });
  }

  function read(headers: Headers) {
    return handlersFor(headers).GET(
      new Request(`${BASE_URL}/api/profile`, { headers }),
    );
  }

  function update(
    headers: Headers,
    body: PutBody,
    { origin = BASE_URL, rawBody, dispatcher }: PutOptions = {},
  ) {
    const requestHeaders = new Headers({ "content-type": "application/json" });
    if (origin !== null) requestHeaders.set("origin", origin);
    return handlersFor(headers, dispatcher).PUT(
      new Request(`${BASE_URL}/api/profile`, {
        method: "PUT",
        headers: requestHeaders,
        body: rawBody ?? JSON.stringify(body),
      }),
    );
  }

  async function seedProfile(
    userId: string,
    overrides: Partial<typeof profiles.$inferInsert> = {},
  ) {
    await testDb.insert(profiles).values({
      userId,
      ...STORED,
      version: STORED_VERSION,
      onboardedAt: ONBOARDED_AT,
      ...overrides,
    });
  }

  async function ok(response: Response, status = 200) {
    expect(response.status).toBe(status);
    return profileSchema.parse(await response.json());
  }

  async function failure(response: Response, status: number) {
    expect(response.status).toBe(status);
    return errorSchema.parse(await response.json());
  }

  function putBody(overrides: PutBody = {}): PutBody {
    return { ...STORED, expectedVersion: STORED_VERSION, ...overrides };
  }

  describe("GET", () => {
    it("returns the signed-in person's profile with no-store caching and a matching request id, without their identity", async () => {
      const { userA } = users;
      await seedProfile(userA.id);

      const response = await read(userA.headers());
      const body = await ok(response);

      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
      expect(body.data.profile).toEqual({
        ...STORED,
        version: STORED_VERSION,
        onboardedAt: ONBOARDED_AT.toISOString(),
      });
      const text = JSON.stringify(body);
      expect(text).not.toContain(userA.id);
      expect(text).not.toContain(userA.email);
    });

    it("answers a read without an Origin header, as browsers send for same-origin reads", async () => {
      await seedProfile(users.userA.id);

      const response = await read(new Headers({ cookie: users.userA.cookie }));

      await ok(response);
    });

    it("answers 404 PROFILE_NOT_FOUND when the person has no profile", async () => {
      const response = await read(users.userA.headers());

      const body = await failure(response, 404);
      expect(body.error.code).toBe("PROFILE_NOT_FOUND");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
    });

    it("never shows another person's profile", async () => {
      const { userA, userB } = users;
      await seedProfile(userA.id);

      const asB = await failure(await read(userB.headers()), 404);

      expect(asB.error.code).toBe("PROFILE_NOT_FOUND");
      await seedProfile(userB.id, {
        summary: "B's own summary",
        skills: ["Go"],
        version: 1,
      });
      const own = await ok(await read(userB.headers()));
      expect(own.data.profile).toMatchObject({
        summary: "B's own summary",
        skills: ["Go"],
        version: 1,
      });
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
    ])("answers 401 UNAUTHENTICATED for $sender", async ({ headers }) => {
      await seedProfile(users.userA.id);

      const body = await failure(await read(headers()), 401);

      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  });

  describe("PUT", () => {
    it("creates the profile on the first save with version 1 and no onboarding date, answering 201", async () => {
      const { userA, userB } = users;

      const response = await update(
        userA.headers(),
        putBody({ expectedVersion: 0 }),
      );
      const body = await ok(response, 201);

      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
      expect(body.data.profile).toEqual({
        ...STORED,
        version: 1,
        onboardedAt: null,
      });
      const text = JSON.stringify(body);
      expect(text).not.toContain(userA.id);
      expect(text).not.toContain(userA.email);
      const [row] = await profilesOf(userA.id);
      expect(row).toMatchObject({
        ...STORED,
        version: 1,
        onboardedAt: null,
      });
      expect(await profilesOf(userB.id)).toEqual([]);
      const reloaded = await ok(await read(userA.headers()));
      expect(reloaded.data.profile).toEqual(body.data.profile);
    });

    it.each([1, STORED_VERSION])(
      "answers 409 PROFILE_VERSION_CONFLICT and creates nothing when there is no profile and expectedVersion is %i",
      async (expectedVersion) => {
        const response = await update(
          users.userA.headers(),
          putBody({ expectedVersion }),
        );

        const body = await failure(response, 409);
        expect(body.error.code).toBe("PROFILE_VERSION_CONFLICT");
        expect(await profilesOf(users.userA.id)).toEqual([]);
      },
    );

    it("updates the profile, answering 200 with the new version and keeping the onboarding date", async () => {
      const { userA } = users;
      await seedProfile(userA.id);

      const response = await update(
        userA.headers(),
        putBody({
          summary: "Now working on search infrastructure",
          skills: ["Elasticsearch", "TypeScript"],
          yearsExperience: 5,
        }),
      );
      const body = await ok(response);

      expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
      expect(body.data.profile).toEqual({
        summary: "Now working on search infrastructure",
        skills: ["Elasticsearch", "TypeScript"],
        yearsExperience: 5,
        version: STORED_VERSION + 1,
        onboardedAt: ONBOARDED_AT.toISOString(),
      });
      const [row] = await profilesOf(userA.id);
      expect(row).toMatchObject({
        summary: "Now working on search infrastructure",
        skills: ["Elasticsearch", "TypeScript"],
        yearsExperience: 5,
        version: STORED_VERSION + 1,
        onboardedAt: ONBOARDED_AT,
      });
    });

    const CONTENT_CHANGES: { change: string; body: PutBody }[] = [
      { change: "the summary", body: { summary: "A new summary" } },
      { change: "the summary being cleared", body: { summary: null } },
      {
        change: "a skill being added",
        body: { skills: [...STORED.skills, "Go"] },
      },
      { change: "a skill being removed", body: { skills: ["TypeScript"] } },
      {
        change: "the order of the skills",
        body: { skills: ["PostgreSQL", "TypeScript"] },
      },
      { change: "the years of experience", body: { yearsExperience: 5 } },
      {
        change: "the years of experience being cleared",
        body: { yearsExperience: null },
      },
    ];

    it.each(CONTENT_CHANGES)(
      "increases the version by exactly 1 for $change",
      async ({ body }) => {
        await seedProfile(users.userA.id);

        const response = await ok(
          await update(users.userA.headers(), putBody(body)),
        );

        expect(response.data.profile.version).toBe(STORED_VERSION + 1);
        const [row] = await profilesOf(users.userA.id);
        expect(row.version).toBe(STORED_VERSION + 1);
      },
    );

    const SAME_CONTENT: { sent: string; body: PutBody }[] = [
      { sent: "identical content", body: {} },
      {
        sent: "content that only differs by whitespace and duplicate skills",
        body: {
          summary: `  ${STORED.summary}  `,
          skills: [" TypeScript", "typescript", "PostgreSQL  "],
        },
      },
    ];

    it.each(SAME_CONTENT)(
      "answers 200 with the same version and content for $sent",
      async ({ body }) => {
        await seedProfile(users.userA.id);

        const response = await ok(
          await update(users.userA.headers(), putBody(body)),
        );

        expect(response.data.profile).toEqual({
          ...STORED,
          version: STORED_VERSION,
          onboardedAt: ONBOARDED_AT.toISOString(),
        });
        const [row] = await profilesOf(users.userA.id);
        expect(row).toMatchObject({
          ...STORED,
          version: STORED_VERSION,
          onboardedAt: ONBOARDED_AT,
        });
      },
    );

    it.each([STORED_VERSION - 1, STORED_VERSION + 1, 0])(
      "answers 409 PROFILE_VERSION_CONFLICT and changes nothing when expectedVersion %i does not match the stored version",
      async (expectedVersion) => {
        await seedProfile(users.userA.id);
        const before = await profilesOf(users.userA.id);

        const response = await update(
          users.userA.headers(),
          putBody({ expectedVersion, summary: "Should not be saved" }),
        );

        const body = await failure(response, 409);
        expect(body.error.code).toBe("PROFILE_VERSION_CONFLICT");
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(await profilesOf(users.userA.id)).toEqual(before);
      },
    );

    it("lets exactly one of two simultaneous saves with the same expectedVersion win", async () => {
      const { userA } = users;
      await seedProfile(userA.id);

      const responses = await Promise.all([
        update(userA.headers(), putBody({ summary: "First writer" })),
        update(userA.headers(), putBody({ summary: "Second writer" })),
      ]);

      expect(
        responses.map((response: Response) => response.status).sort(),
      ).toEqual([200, 409]);
      const loser = responses.find(
        (response: Response) => response.status === 409,
      );
      if (!loser) throw new Error("Expected one save to be rejected");
      const loserBody = await failure(loser, 409);
      expect(loserBody.error.code).toBe("PROFILE_VERSION_CONFLICT");
      const winner = responses.find(
        (response: Response) => response.status === 200,
      );
      if (!winner) throw new Error("Expected one save to succeed");
      const winnerBody = await ok(winner);
      const [row] = await profilesOf(userA.id);
      expect(row.version).toBe(STORED_VERSION + 1);
      expect(row.summary).toBe(winnerBody.data.profile.summary);
    });

    it("creates and sends one profile_changed run per active search when the version rises, and returns their ids", async () => {
      const { userA, userB } = users;
      await seedProfile(userA.id);
      const active = await createSavedSearch({
        userId: userA.id,
        criteriaVersion: 2,
      });
      await createSavedSearch({ userId: userA.id, status: "paused" });
      await createSavedSearch({ userId: userA.id, status: "archived" });
      await createSavedSearch({ userId: userB.id });
      const searchesBefore = await savedSearchesOf(userA.id);
      const dispatcher = recordingDispatcher();

      const body = await ok(
        await update(
          userA.headers(),
          putBody({ skills: ["Go"], yearsExperience: 9 }),
          { dispatcher },
        ),
      );

      const runs = await allRuns();
      expect(runs).toHaveLength(1);
      expect(runs[0]).toMatchObject({
        savedSearchId: active.id,
        trigger: "profile_changed",
        status: "pending",
        criteriaVersion: 2,
        profileVersion: STORED_VERSION + 1,
        idempotencyKey: `profile-changed:${active.id}:${STORED_VERSION + 1}`,
      });
      expect(body.data.searchRunIds).toEqual([runs[0].id]);
      expect(dispatcher.sent).toEqual([runs[0].id]);
      expect(await savedSearchesOf(userA.id)).toEqual(searchesBefore);
    });

    it("creates no run when the save leaves the version unchanged", async () => {
      const { userA } = users;
      await seedProfile(userA.id);
      await createSavedSearch({ userId: userA.id });
      const dispatcher = recordingDispatcher();

      const body = await ok(
        await update(userA.headers(), putBody(), { dispatcher }),
      );

      expect(body.data.searchRunIds).toEqual([]);
      expect(await allRuns()).toEqual([]);
      expect(dispatcher.sent).toEqual([]);
    });

    it("keeps the saved profile and its pending runs when the queue refuses them", async () => {
      const { userA } = users;
      await seedProfile(userA.id);
      await createSavedSearch({ userId: userA.id });

      const body = await ok(
        await update(userA.headers(), putBody({ yearsExperience: 7 }), {
          dispatcher: recordingDispatcher({ failing: true }),
        }),
      );

      expect(body.data.profile.version).toBe(STORED_VERSION + 1);
      const runs = await allRuns();
      expect(runs.map((run) => run.status)).toEqual(["pending"]);
      expect(body.data.searchRunIds).toEqual([runs[0].id]);
    });

    it("never changes another person's profile, and cannot be pointed at it", async () => {
      const { userA, userB } = users;
      await seedProfile(userA.id);
      const before = await profilesOf(userA.id);

      const stale = await failure(
        await update(userB.headers(), putBody({ summary: "B overwrites A" })),
        409,
      );
      const smuggled = await failure(
        await update(
          userB.headers(),
          putBody({ expectedVersion: 0, userId: userA.id }),
        ),
        422,
      );
      const created = await ok(
        await update(
          userB.headers(),
          putBody({ expectedVersion: 0, summary: "B's own summary" }),
        ),
        201,
      );

      expect(stale.error.code).toBe("PROFILE_VERSION_CONFLICT");
      expect(smuggled.error.code).toBe("INVALID_FIELD");
      expect(created.data.profile.summary).toBe("B's own summary");
      expect(await profilesOf(userA.id)).toEqual(before);
      const [rowB] = await profilesOf(userB.id);
      expect(rowB).toMatchObject({ summary: "B's own summary", version: 1 });
    });

    it("stores text that looks like SQL as plain text", async () => {
      const text = "'; DROP TABLE profiles; --";

      const body = await ok(
        await update(
          users.userA.headers(),
          putBody({ expectedVersion: 0, summary: text, skills: [text] }),
        ),
        201,
      );

      expect(body.data.profile.summary).toBe(text);
      expect(body.data.profile.skills).toEqual([text]);
      expect(await profilesOf(users.userA.id)).toHaveLength(1);
    });

    const INVALID_BODIES: { problem: string; body: PutBody; field: string }[] =
      [
        {
          problem: "a summary over 1000 characters",
          body: putBody({ summary: "s".repeat(MAX_SUMMARY_LENGTH + 1) }),
          field: "summary",
        },
        {
          problem: "a summary that is not text",
          body: putBody({ summary: 12 }),
          field: "summary",
        },
        {
          problem: "more than 30 skills",
          body: putBody({
            skills: Array.from(
              { length: MAX_SKILLS + 1 },
              (_, index) => `skill ${index}`,
            ),
          }),
          field: "skills",
        },
        {
          problem: "a skill over 40 characters",
          body: putBody({ skills: ["k".repeat(MAX_SKILL_LENGTH + 1)] }),
          field: "skills.0",
        },
        {
          problem: "a blank skill",
          body: putBody({ skills: ["TypeScript", "   "] }),
          field: "skills.1",
        },
        {
          problem: "no skills field",
          body: { summary: null, yearsExperience: null, expectedVersion: 3 },
          field: "skills",
        },
        {
          problem: "years of experience over 50",
          body: putBody({ yearsExperience: MAX_YEARS + 1 }),
          field: "yearsExperience",
        },
        {
          problem: "fractional years of experience",
          body: putBody({ yearsExperience: 2.5 }),
          field: "yearsExperience",
        },
        {
          problem: "no expectedVersion",
          body: { ...STORED },
          field: "expectedVersion",
        },
        {
          problem: "a negative expectedVersion",
          body: putBody({ expectedVersion: -1 }),
          field: "expectedVersion",
        },
        {
          problem: "a fractional expectedVersion",
          body: putBody({ expectedVersion: 1.5 }),
          field: "expectedVersion",
        },
        {
          problem: "an expectedVersion sent as text",
          body: putBody({ expectedVersion: "3" }),
          field: "expectedVersion",
        },
      ];

    it.each(INVALID_BODIES)(
      "answers 422 INVALID_FIELD naming $field for $problem and changes nothing",
      async ({ body, field }) => {
        await seedProfile(users.userA.id);
        const before = await profilesOf(users.userA.id);

        const parsed = await failure(
          await update(users.userA.headers(), body),
          422,
        );

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(parsed.error.details?.map((detail) => detail.field)).toContain(
          field,
        );
        expect(await profilesOf(users.userA.id)).toEqual(before);
      },
    );

    it.each([
      { key: "userId", value: "00000000-0000-4000-8000-000000000001" },
      { key: "onboardedAt", value: NOW.toISOString() },
      { key: "version", value: 99 },
      { key: "timezone", value: "America/New_York" },
    ])(
      "answers 422 INVALID_FIELD for the unknown key $key and changes nothing",
      async ({ key, value }) => {
        await seedProfile(users.userA.id);
        const before = await profilesOf(users.userA.id);

        const parsed = await failure(
          await update(users.userA.headers(), putBody({ [key]: value })),
          422,
        );

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(await profilesOf(users.userA.id)).toEqual(before);
      },
    );

    it("answers 400 INVALID_JSON for a body that is not JSON", async () => {
      await seedProfile(users.userA.id);
      const before = await profilesOf(users.userA.id);

      const parsed = await failure(
        await update(users.userA.headers(), {}, { rawBody: "{not json" }),
        400,
      );

      expect(parsed.error.code).toBe("INVALID_JSON");
      expect(await profilesOf(users.userA.id)).toEqual(before);
    });

    it("answers 413 PAYLOAD_TOO_LARGE for a body over 8 KB", async () => {
      await seedProfile(users.userA.id);
      const before = await profilesOf(users.userA.id);

      const parsed = await failure(
        await update(
          users.userA.headers(),
          putBody({ summary: "s".repeat(OVERSIZE_SUMMARY_LENGTH) }),
        ),
        413,
      );

      expect(parsed.error.code).toBe("PAYLOAD_TOO_LARGE");
      expect(await profilesOf(users.userA.id)).toEqual(before);
    });

    it("needs no Idempotency-Key header", async () => {
      await seedProfile(users.userA.id);

      const response = await update(
        users.userA.headers(),
        putBody({ skills: ["Go"] }),
      );

      await ok(response);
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
        const body = await failure(
          await update(headers(), putBody({ expectedVersion: 0 })),
          401,
        );

        expect(body.error.code).toBe("UNAUTHENTICATED");
        expect(await profilesOf(users.userA.id)).toEqual([]);
      },
    );

    it.each([
      { origin: EVIL_ORIGIN, description: "a different site" },
      { origin: null, description: "no origin header" },
    ])(
      "answers 403 INVALID_ORIGIN for a request from $description and changes nothing",
      async ({ origin }) => {
        await seedProfile(users.userA.id);
        const before = await profilesOf(users.userA.id);

        const parsed = await failure(
          await update(users.userA.headers(), putBody({ skills: ["Go"] }), {
            origin,
          }),
          403,
        );

        expect(parsed.error.code).toBe("INVALID_ORIGIN");
        expect(await profilesOf(users.userA.id)).toEqual(before);
      },
    );
  });
});
