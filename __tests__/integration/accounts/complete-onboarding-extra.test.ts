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
import { createOnboardingHandler } from "../../../lib/accounts/onboarding-route";
import { createProfileHandlers } from "../../../lib/accounts/profile-route";
import {
  BASE_URL,
  createAuthHarness,
  type AuthHarness,
} from "../auth/auth-harness";
import { createAuthenticator } from "../auth/authenticator";
import { captureLogs } from "../auth/capture-logs";
import {
  createSignedInUsers,
  type SignedInUsers,
} from "../auth/signed-in-users";
import { emptyTables, endConnection, testDb } from "../db";
import {
  CRITERIA_INPUT,
  PROFILE_INPUT,
  allRuns,
  profilesOf,
  savedSearchesOf,
} from "../db/onboarding-fixtures";
import { NOW, createFreshBoard, createJob } from "../db/search-run-fixtures";
import { executingDispatcher } from "../db/search-run-dispatchers";

const NUL = "\u0000";
const KEY = "onboarding-extra-key";
const DATABASE_ERROR_TEXT = "connection refused by 10.0.0.5:5432";
const EDITED_PROFILE = {
  summary: "Now working on search infrastructure",
  skills: ["Elasticsearch", "TypeScript"],
  yearsExperience: 6,
};

const createdSchema = z.object({
  data: z.object({
    profile: z.object({
      summary: z.string().nullable(),
      skills: z.array(z.string()),
      yearsExperience: z.number().nullable(),
      version: z.number(),
      onboardedAt: z.string(),
    }),
    savedSearch: z.object({ id: z.uuid() }),
    searchRun: z.object({ id: z.uuid() }),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

const profileSchema = z.object({
  data: z.object({ profile: z.object({ version: z.number() }) }),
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

describe("POST /api/onboarding edge cases", () => {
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

  function onboardingRequest(body: unknown) {
    return new Request(`${BASE_URL}/api/onboarding`, {
      method: "POST",
      headers: new Headers({
        "content-type": "application/json",
        origin: BASE_URL,
        "idempotency-key": KEY,
      }),
      body: JSON.stringify(body),
    });
  }

  function onboard(
    body: unknown = { criteria: CRITERIA_INPUT, profile: PROFILE_INPUT },
  ) {
    return createOnboardingHandler({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: executingDispatcher().dispatchSearchRun,
      authenticate: authenticator.as(users.userA.headers()),
      trustedOrigin: BASE_URL,
    })(onboardingRequest(body));
  }

  function saveProfile(body: Record<string, unknown>) {
    return createProfileHandlers({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: executingDispatcher().dispatchSearchRun,
      authenticate: authenticator.as(users.userA.headers()),
      trustedOrigin: BASE_URL,
    }).PUT(
      new Request(`${BASE_URL}/api/profile`, {
        method: "PUT",
        headers: new Headers({
          "content-type": "application/json",
          origin: BASE_URL,
        }),
        body: JSON.stringify(body),
      }),
    );
  }

  async function createProfileViaPut(profile = PROFILE_INPUT) {
    const response = await saveProfile({ ...profile, expectedVersion: 0 });
    expect(response.status).toBe(201);
    return profileSchema.parse(await response.json()).data.profile;
  }

  async function created(response: Response) {
    expect(response.status).toBe(201);
    return createdSchema.parse(await response.json());
  }

  async function failure(response: Response, status: number) {
    expect(response.status).toBe(status);
    return errorSchema.parse(await response.json());
  }

  describe("NUL characters", () => {
    it.each([
      {
        field: "summary",
        profile: { ...PROFILE_INPUT, summary: `Payments${NUL}APIs` },
      },
      {
        field: "skills.1",
        profile: { ...PROFILE_INPUT, skills: ["TypeScript", `Post${NUL}gres`] },
      },
    ])(
      "answers 422 INVALID_FIELD naming $field and creates nothing",
      async ({ field, profile }) => {
        const parsed = await failure(
          await onboard({ criteria: CRITERIA_INPUT, profile }),
          422,
        );

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(parsed.error.details?.map((detail) => detail.field)).toEqual(
          expect.arrayContaining([expect.stringContaining(field)]),
        );
        expect(await profilesOf(users.userA.id)).toEqual([]);
        expect(await savedSearchesOf(users.userA.id)).toEqual([]);
        expect(await allRuns()).toEqual([]);
      },
    );
  });

  it("answers 503 DATABASE_UNAVAILABLE in the standard envelope without error text when authentication cannot reach the database", async () => {
    const logged = captureLogs();
    const handler = createOnboardingHandler({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: executingDispatcher().dispatchSearchRun,
      authenticate: async () => {
        throw new Error(DATABASE_ERROR_TEXT);
      },
      trustedOrigin: BASE_URL,
    });

    const response = await handler(
      onboardingRequest({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
    );

    const body = await failure(response, 503);
    expect(body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
    expect(JSON.stringify(body)).not.toContain(DATABASE_ERROR_TEXT);
    expect(logged()).not.toContain(DATABASE_ERROR_TEXT);
    expect(await profilesOf(users.userA.id)).toEqual([]);
    expect(await allRuns()).toEqual([]);
  });

  describe("replay after the profile was edited", () => {
    it("returns the original saved search and run, creates nothing and keeps the edited profile", async () => {
      const { userA } = users;
      const first = await created(await onboard());
      const onboardedVersion = first.data.profile.version;
      const edited = profileSchema.parse(
        await (
          await saveProfile({
            ...EDITED_PROFILE,
            expectedVersion: onboardedVersion,
          })
        ).json(),
      );
      expect(edited.data.profile.version).toBe(onboardedVersion + 1);
      const profileBefore = await profilesOf(userA.id);
      const runsBefore = await allRuns();

      const replay = await created(await onboard());

      expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
      expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
      expect(await savedSearchesOf(userA.id)).toHaveLength(1);
      expect(await allRuns()).toEqual(runsBefore);
      expect(await profilesOf(userA.id)).toEqual(profileBefore);
      expect(profileBefore[0]).toMatchObject({
        ...EDITED_PROFILE,
        version: onboardedVersion + 1,
      });
    });

    it("records the profile version that onboarding produced on the first run", async () => {
      const first = await created(await onboard());
      await saveProfile({
        ...EDITED_PROFILE,
        expectedVersion: first.data.profile.version,
      });

      await created(await onboard());

      const run = (await allRuns()).find(
        (row) => row.id === first.data.searchRun.id,
      );
      expect(run?.profileVersion).toBe(first.data.profile.version);
    });
  });

  describe("completing a profile that was created by a profile save", () => {
    it("keeps the version and sets the onboarding date when the content is the same", async () => {
      const { userA } = users;
      const existing = await createProfileViaPut();
      expect((await profilesOf(userA.id))[0].onboardedAt).toBeNull();

      const body = await created(await onboard());

      expect(body.data.profile.version).toBe(existing.version);
      const rows = await profilesOf(userA.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        ...PROFILE_INPUT,
        version: existing.version,
        onboardedAt: NOW,
      });
      const [run] = await allRuns();
      expect(run.profileVersion).toBe(existing.version);
    });

    it("increases the version by 1 and sets the onboarding date when the content differs", async () => {
      const { userA } = users;
      const existing = await createProfileViaPut(EDITED_PROFILE);

      const body = await created(await onboard());

      expect(body.data.profile.version).toBe(existing.version + 1);
      const rows = await profilesOf(userA.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        ...PROFILE_INPUT,
        version: existing.version + 1,
        onboardedAt: NOW,
      });
      const [run] = await allRuns();
      expect(run.profileVersion).toBe(existing.version + 1);
    });
  });
});
