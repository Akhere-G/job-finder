import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { savedSearches } from "../../../db/saved-search-schema";
import { createOnboardingHandler } from "../../../lib/accounts/onboarding-route";
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { criteriaHash } from "../../../lib/searches/criteria-hash";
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
  CRITERIA_INPUT,
  PROFILE_INPUT,
  allRuns,
  profilesOf,
  savedSearchesOf,
} from "../db/onboarding-fixtures";
import { NOW, createFreshBoard, createJob } from "../db/search-run-fixtures";
import { executingDispatcher } from "../db/search-run-dispatchers";

const KEY = "onboarding-replay-key";
const OTHER_CRITERIA = {
  ...CRITERIA_INPUT,
  roles: [{ title: "Data Engineer" }],
};
const EDITED_CRITERIA_VERSION = 2;

const createdSchema = z.object({
  data: z.object({
    profile: z.object({
      summary: z.string().nullable(),
      skills: z.array(z.string()),
      yearsExperience: z.number().nullable(),
      version: z.number(),
    }),
    savedSearch: z.object({ id: z.uuid() }),
    searchRun: z.object({ id: z.uuid() }),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string().min(1) }),
  meta: z.object({ requestId: z.string().min(1) }),
});

describe("POST /api/onboarding replay", () => {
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

  function onboard(body: unknown) {
    const handler = createOnboardingHandler({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: executingDispatcher().dispatchSearchRun,
      authenticate: authenticator.as(users.userA.headers()),
      trustedOrigin: BASE_URL,
    });
    return handler(
      new Request(`${BASE_URL}/api/onboarding`, {
        method: "POST",
        headers: new Headers({
          "content-type": "application/json",
          origin: BASE_URL,
          "idempotency-key": KEY,
        }),
        body: JSON.stringify(body),
      }),
    );
  }

  async function created(response: Response) {
    expect(response.status).toBe(201);
    return createdSchema.parse(await response.json());
  }

  async function reused(response: Response) {
    expect(response.status).toBe(409);
    const body = errorSchema.parse(await response.json());
    expect(body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  }

  it("returns the original profile, search and run when the same key comes back with an identical body", async () => {
    const first = await created(
      await onboard({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
    );
    const storedBefore = await profilesOf(users.userA.id);

    const replay = await created(
      await onboard({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
    );

    expect(replay.data.profile).toEqual(first.data.profile);
    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    expect(await profilesOf(users.userA.id)).toEqual(storedBefore);
    expect(await savedSearchesOf(users.userA.id)).toHaveLength(1);
    expect(await allRuns()).toHaveLength(1);
  });

  const CHANGED_PROFILES: {
    change: string;
    profile: typeof PROFILE_INPUT;
  }[] = [
    {
      change: "summary",
      profile: { ...PROFILE_INPUT, summary: "A completely different summary" },
    },
    {
      change: "skills order",
      profile: { ...PROFILE_INPUT, skills: ["PostgreSQL", "TypeScript"] },
    },
    {
      change: "skills content",
      profile: { ...PROFILE_INPUT, skills: ["TypeScript", "Kubernetes"] },
    },
    {
      change: "years of experience",
      profile: { ...PROFILE_INPUT, yearsExperience: 9 },
    },
  ];

  it.each(CHANGED_PROFILES)(
    "answers 409 IDEMPOTENCY_KEY_REUSED when the key comes back with a changed $change and leaves the stored profile unchanged",
    async ({ profile }) => {
      const first = await created(
        await onboard({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
      );
      const storedBefore = await profilesOf(users.userA.id);

      await reused(await onboard({ criteria: CRITERIA_INPUT, profile }));

      expect(await profilesOf(users.userA.id)).toEqual(storedBefore);
      const searches = await savedSearchesOf(users.userA.id);
      expect(searches.map((search) => search.id)).toEqual([
        first.data.savedSearch.id,
      ]);
      expect(await allRuns()).toHaveLength(1);
    },
  );

  it("answers 409 IDEMPOTENCY_KEY_REUSED when the key comes back with different criteria", async () => {
    await created(
      await onboard({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
    );

    await reused(
      await onboard({ criteria: OTHER_CRITERIA, profile: PROFILE_INPUT }),
    );

    expect(await savedSearchesOf(users.userA.id)).toHaveLength(1);
    expect(await allRuns()).toHaveLength(1);
  });

  it("treats a profile that normalises to the same values as identical", async () => {
    const first = await created(
      await onboard({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
    );

    const replay = await created(
      await onboard({
        criteria: CRITERIA_INPUT,
        profile: {
          summary: `  ${PROFILE_INPUT.summary}  `,
          skills: [" TypeScript", "typescript", "PostgreSQL  "],
          yearsExperience: PROFILE_INPUT.yearsExperience,
        },
      }),
    );

    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    expect(replay.data.profile).toEqual(first.data.profile);
    expect(await allRuns()).toHaveLength(1);
  });

  it("compares a replay with the first request, not with the search's current criteria", async () => {
    const first = await created(
      await onboard({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
    );
    const edited = canonicaliseCriteria(OTHER_CRITERIA);
    await testDb
      .update(savedSearches)
      .set({
        criteria: edited,
        criteriaHash: criteriaHash(edited),
        criteriaVersion: EDITED_CRITERIA_VERSION,
      })
      .where(eq(savedSearches.id, first.data.savedSearch.id));

    const replay = await created(
      await onboard({ criteria: CRITERIA_INPUT, profile: PROFILE_INPUT }),
    );

    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    expect(await allRuns()).toHaveLength(1);
  });
});
