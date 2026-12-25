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
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { createSavedSearchHandler } from "../../../lib/searches/create-saved-search-route";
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
  DEFAULT_NAME,
  allRuns,
  savedSearchesOf,
} from "../db/onboarding-fixtures";
import { NOW, createFreshBoard, createJob } from "../db/search-run-fixtures";
import { executingDispatcher } from "../db/search-run-dispatchers";

const KEY = "create-search-replay-key";
const FIRST_NAME = "Remote TypeScript roles";
const OTHER_NAME = "Something else entirely";
const OTHER_CRITERIA = {
  ...CRITERIA_INPUT,
  roles: [{ title: "Data Engineer" }],
};
const EDITED_CRITERIA_VERSION = 2;

const createdSchema = z.object({
  data: z.object({
    savedSearch: z.object({ id: z.uuid(), name: z.string() }),
    searchRun: z.object({ id: z.uuid() }),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string().min(1) }),
  meta: z.object({ requestId: z.string().min(1) }),
});

describe("POST /api/saved-searches replay", () => {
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

  function create(body: unknown) {
    const handler = createSavedSearchHandler({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: executingDispatcher().dispatchSearchRun,
      authenticate: authenticator.as(users.userA.headers()),
      trustedOrigin: BASE_URL,
    });
    return handler(
      new Request(`${BASE_URL}/api/saved-searches`, {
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

  async function expectOnlyTheOriginal(searchId: string, name: string) {
    const searches = await savedSearchesOf(users.userA.id);
    expect(searches).toHaveLength(1);
    expect(searches[0]).toMatchObject({ id: searchId, name });
    expect(await allRuns()).toHaveLength(1);
  }

  it("returns the original search and run when the same key comes back with an identical body", async () => {
    const first = await created(
      await create({ name: FIRST_NAME, criteria: CRITERIA_INPUT }),
    );

    const replay = await created(
      await create({ name: FIRST_NAME, criteria: CRITERIA_INPUT }),
    );

    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    await expectOnlyTheOriginal(first.data.savedSearch.id, FIRST_NAME);
  });

  it("answers 409 IDEMPOTENCY_KEY_REUSED when the key comes back with a different name", async () => {
    const first = await created(
      await create({ name: FIRST_NAME, criteria: CRITERIA_INPUT }),
    );

    await reused(await create({ name: OTHER_NAME, criteria: CRITERIA_INPUT }));

    await expectOnlyTheOriginal(first.data.savedSearch.id, FIRST_NAME);
  });

  it("answers 409 IDEMPOTENCY_KEY_REUSED when the key comes back with different criteria", async () => {
    const first = await created(
      await create({ name: FIRST_NAME, criteria: CRITERIA_INPUT }),
    );

    await reused(await create({ name: FIRST_NAME, criteria: OTHER_CRITERIA }));

    await expectOnlyTheOriginal(first.data.savedSearch.id, FIRST_NAME);
  });

  it("replays when the name is omitted both times", async () => {
    const first = await created(await create({ criteria: CRITERIA_INPUT }));

    const replay = await created(await create({ criteria: CRITERIA_INPUT }));

    expect(first.data.savedSearch.name).toBe(DEFAULT_NAME);
    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    await expectOnlyTheOriginal(first.data.savedSearch.id, DEFAULT_NAME);
  });

  it("compares a replay with the first request, not with the search's current criteria", async () => {
    const first = await created(
      await create({ name: FIRST_NAME, criteria: CRITERIA_INPUT }),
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
      await create({ name: FIRST_NAME, criteria: CRITERIA_INPUT }),
    );

    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    expect(await allRuns()).toHaveLength(1);
  });
});
