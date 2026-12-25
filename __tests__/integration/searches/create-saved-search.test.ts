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
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { createSavedSearchHandler } from "../../../lib/searches/create-saved-search-route";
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
  profilesOf,
  savedSearchesOf,
} from "../db/onboarding-fixtures";
import {
  NOW,
  createFreshBoard,
  createJob,
  createSavedSearch,
  findMatchesOf,
} from "../db/search-run-fixtures";
import {
  executingDispatcher,
  recordingDispatcher,
} from "../db/search-run-dispatchers";

const KEY = "create-search-key-1";
const OTHER_KEY = "create-search-key-2";
const CUSTOM_NAME = "Remote TypeScript roles";
const OTHER_CRITERIA = {
  ...CRITERIA_INPUT,
  roles: [{ title: "Data Engineer" }],
};

const createdSchema = z.object({
  data: z.object({
    savedSearch: z.object({
      id: z.uuid(),
      name: z.string(),
      status: z.string(),
      criteria: z.unknown(),
      criteriaVersion: z.number(),
    }),
    searchRun: z.object({
      id: z.uuid(),
      status: z.string(),
      trigger: z.string(),
    }),
    dispatchStatus: z.enum(["sent", "pending"]),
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

type RequestOptions = {
  key?: string | null;
  origin?: string;
  dispatchSearchRun?: (searchRunId: string) => Promise<void>;
};

describe("POST /api/saved-searches", () => {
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

  function create(
    headers: Headers,
    body: unknown,
    {
      key = KEY,
      origin = BASE_URL,
      dispatchSearchRun = executingDispatcher().dispatchSearchRun,
    }: RequestOptions = {},
  ) {
    const handler = createSavedSearchHandler({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun,
      authenticate: authenticator.as(headers),
      trustedOrigin: BASE_URL,
    });
    const requestHeaders = new Headers({
      "content-type": "application/json",
      origin,
    });
    if (key !== null) requestHeaders.set("idempotency-key", key);
    return handler(
      new Request(`${BASE_URL}/api/saved-searches`, {
        method: "POST",
        headers: requestHeaders,
        body: JSON.stringify(body),
      }),
    );
  }

  async function created(response: Response) {
    expect(response.status).toBe(201);
    return createdSchema.parse(await response.json());
  }

  async function failure(response: Response, status: number) {
    expect(response.status).toBe(status);
    return errorSchema.parse(await response.json());
  }

  it("adds a second independent active search with its first run and leaves the existing search untouched", async () => {
    const { userA } = users;
    const existing = await createSavedSearch({
      userId: userA.id,
      name: "Existing search",
    });
    const before = (await savedSearchesOf(userA.id))[0];

    const response = await create(userA.headers(), {
      criteria: CRITERIA_INPUT,
    });
    const body = await created(response);

    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
    expect(body.data.savedSearch).toMatchObject({
      name: DEFAULT_NAME,
      status: "active",
      criteria: canonicaliseCriteria(CRITERIA_INPUT),
      criteriaVersion: 1,
    });
    expect(body.data.savedSearch.id).not.toBe(existing.id);
    expect(body.data.searchRun).toMatchObject({
      status: "complete",
      trigger: "created",
    });
    const searches = await savedSearchesOf(userA.id);
    expect(searches).toHaveLength(2);
    expect(searches.map((search) => search.status)).toEqual([
      "active",
      "active",
    ]);
    expect(searches.find((search) => search.id === existing.id)).toEqual(
      before,
    );
    const runs = await allRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0].savedSearchId).toBe(body.data.savedSearch.id);
    expect(runs[0].idempotencyKey).toBe(`create-search:${userA.id}:${KEY}`);
    expect(await findMatchesOf(runs[0].id)).toHaveLength(1);
    expect(await profilesOf(userA.id)).toEqual([]);
  });

  it("sends the new run to the queue and answers with it still pending", async () => {
    const dispatcher = recordingDispatcher();

    const body = await created(
      await create(
        users.userA.headers(),
        { criteria: CRITERIA_INPUT },
        { dispatchSearchRun: dispatcher.dispatchSearchRun },
      ),
    );

    expect(body.data.searchRun.status).toBe("pending");
    expect(body.data.dispatchStatus).toBe("sent");
    expect(dispatcher.sent).toEqual([body.data.searchRun.id]);
  });

  it("uses the name the person gave", async () => {
    const body = await created(
      await create(users.userA.headers(), {
        name: CUSTOM_NAME,
        criteria: CRITERIA_INPUT,
      }),
    );

    expect(body.data.savedSearch.name).toBe(CUSTOM_NAME);
  });

  it("returns the original search when the same key is replayed and creates nothing more", async () => {
    const { userA } = users;
    const first = await created(
      await create(userA.headers(), { criteria: CRITERIA_INPUT }),
    );

    const replay = await created(
      await create(userA.headers(), { criteria: CRITERIA_INPUT }),
    );

    expect(replay.data.savedSearch.id).toBe(first.data.savedSearch.id);
    expect(replay.data.searchRun.id).toBe(first.data.searchRun.id);
    expect(await savedSearchesOf(userA.id)).toHaveLength(1);
    expect(await allRuns()).toHaveLength(1);
  });

  it("answers 409 IDEMPOTENCY_KEY_REUSED when the key comes back with different criteria", async () => {
    const { userA } = users;
    await created(await create(userA.headers(), { criteria: CRITERIA_INPUT }));

    const reuse = await create(userA.headers(), { criteria: OTHER_CRITERIA });

    const body = await failure(reuse, 409);
    expect(body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(await savedSearchesOf(userA.id)).toHaveLength(1);
  });

  it("creates a new search for a new key even when the criteria repeat", async () => {
    const { userA } = users;
    await created(await create(userA.headers(), { criteria: CRITERIA_INPUT }));

    await created(
      await create(
        userA.headers(),
        { criteria: CRITERIA_INPUT },
        { key: OTHER_KEY },
      ),
    );

    expect(await savedSearchesOf(userA.id)).toHaveLength(2);
  });

  it("answers 401 UNAUTHENTICATED for a signed-out visitor and creates nothing", async () => {
    const body = await failure(
      await create(new Headers({ origin: BASE_URL }), {
        criteria: CRITERIA_INPUT,
      }),
      401,
    );

    expect(body.error.code).toBe("UNAUTHENTICATED");
    expect(await allRuns()).toEqual([]);
    expect(await savedSearchesOf(users.userA.id)).toEqual([]);
  });

  it("answers 403 INVALID_ORIGIN for a cross-site request and creates nothing", async () => {
    const body = await failure(
      await create(
        users.userA.headers(),
        { criteria: CRITERIA_INPUT },
        { origin: "https://evil.example" },
      ),
      403,
    );

    expect(body.error.code).toBe("INVALID_ORIGIN");
    expect(await savedSearchesOf(users.userA.id)).toEqual([]);
  });

  const INVALID_REQUESTS: { problem: string; body: unknown }[] = [
    { problem: "no criteria", body: { name: CUSTOM_NAME } },
    {
      problem: "no role",
      body: { criteria: { ...CRITERIA_INPUT, roles: [] } },
    },
    {
      problem: "an unknown key",
      body: { criteria: CRITERIA_INPUT, userId: "someone-else" },
    },
    {
      problem: "a name over 80 characters",
      body: { name: "n".repeat(81), criteria: CRITERIA_INPUT },
    },
  ];

  it.each(INVALID_REQUESTS)(
    "answers 422 INVALID_FIELD for $problem and creates nothing",
    async ({ body }) => {
      const parsed = await failure(
        await create(users.userA.headers(), body),
        422,
      );

      expect(parsed.error.code).toBe("INVALID_FIELD");
      expect(parsed.error.details?.length).toBeGreaterThan(0);
      expect(await savedSearchesOf(users.userA.id)).toEqual([]);
      expect(await allRuns()).toEqual([]);
    },
  );

  it("answers 422 naming the Idempotency-Key field when the header is missing", async () => {
    const parsed = await failure(
      await create(
        users.userA.headers(),
        { criteria: CRITERIA_INPUT },
        { key: null },
      ),
      422,
    );

    expect(parsed.error.details).toEqual([
      { field: "Idempotency-Key", message: expect.any(String) },
    ]);
    expect(await savedSearchesOf(users.userA.id)).toEqual([]);
  });
});
