import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createRunHandlers } from "../../../lib/searches/run-routes";
import { createSavedSearchHandlers } from "../../../lib/searches/saved-search-routes";
import { endConnection } from "../db";
import {
  executingDispatcher,
  recordingDispatcher,
} from "../db/search-run-dispatchers";
import {
  findMatchesOf,
  findRunsOf,
  findSavedSearch,
} from "../db/search-run-fixtures";
import {
  OTHER_CRITERIA_INPUT,
  apiRequest,
  createOwnedSearch,
  failure,
  limiter,
  routeDeps,
  runSummarySchema,
  searchContext,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "./route-kit";

const KEY = "run-now-key-1";
const OTHER_KEY = "run-now-key-2";
const RETRY_AFTER_SECONDS = 1800;

const ranSchema = z.object({
  searchRun: runSummarySchema,
  dispatchStatus: z.enum(["sent", "pending"]),
});
const QUEUED = 202;

type Dispatcher = { dispatchSearchRun: (searchRunId: string) => Promise<void> };

describe("POST /api/saved-searches/:searchId/runs", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  type RunNowOptions = {
    headers?: Headers;
    key?: string | null;
    origin?: string;
    limit?: ReturnType<typeof limiter>;
    dispatcher?: Dispatcher;
  };

  function runNow(searchId: string, options: RunNowOptions = {}) {
    const {
      headers = kit.users.userA.headers(),
      key = KEY,
      origin,
      limit = limiter(),
      dispatcher = executingDispatcher(),
    } = options;
    const { POST } = createRunHandlers({
      ...routeDeps(kit, headers, dispatcher.dispatchSearchRun),
      checkRunNowLimit: limit.checkRunNowLimit,
    });
    return POST(
      apiRequest(`/${searchId}/runs`, { method: "POST", key, origin }),
      searchContext(searchId),
    );
  }

  it("creates an on_demand run, sends it to the queue and answers 202 with the pending run", async () => {
    const { userA } = kit.users;
    const search = await createOwnedSearch(userA.id);
    const limit = limiter();
    const dispatcher = recordingDispatcher();

    const body = await success(
      await runNow(search.id, { limit, dispatcher }),
      QUEUED,
      ranSchema,
    );

    expect(body).toMatchObject({
      searchRun: {
        status: "pending",
        trigger: "on_demand",
        criteriaVersion: 1,
      },
      dispatchStatus: "sent",
    });
    const runs = await findRunsOf(search.id);
    expect(runs).toHaveLength(1);
    expect(runs[0].idempotencyKey).toBe(`on-demand:${search.id}:${KEY}`);
    expect(dispatcher.sent).toEqual([runs[0].id]);
    expect(await findMatchesOf(runs[0].id)).toEqual([]);
    expect(limit.checkedUsers).toEqual([userA.id]);
  });

  it("keeps the run and answers 202 with dispatchStatus pending when the send fails", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);

    const body = await success(
      await runNow(search.id, {
        dispatcher: recordingDispatcher({ failing: true }),
      }),
      QUEUED,
      ranSchema,
    );

    expect(body).toMatchObject({
      searchRun: { status: "pending" },
      dispatchStatus: "pending",
    });
    const runs = await findRunsOf(search.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ id: body.searchRun.id, status: "pending" });
  });

  it("re-sends the same run when the key is retried after a failed send", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);
    const first = await success(
      await runNow(search.id, {
        dispatcher: recordingDispatcher({ failing: true }),
      }),
      QUEUED,
      ranSchema,
    );
    const dispatcher = recordingDispatcher();

    const retry = await success(
      await runNow(search.id, { dispatcher }),
      QUEUED,
      ranSchema,
    );

    expect(retry).toMatchObject({
      searchRun: { id: first.searchRun.id, status: "pending" },
      dispatchStatus: "sent",
    });
    expect(dispatcher.sent).toEqual([first.searchRun.id]);
    expect(await findRunsOf(search.id)).toHaveLength(1);
  });

  it("returns the finished run without sending it again when the same key is replayed", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);
    const first = await success(await runNow(search.id), QUEUED, ranSchema);
    const dispatcher = recordingDispatcher();

    const replay = await success(
      await runNow(search.id, { dispatcher }),
      QUEUED,
      ranSchema,
    );

    expect(replay.searchRun).toMatchObject({
      id: first.searchRun.id,
      status: "complete",
    });
    expect(replay.dispatchStatus).toBe("sent");
    expect(dispatcher.sent).toEqual([]);
    expect(await findRunsOf(search.id)).toHaveLength(1);
    expect((await findSavedSearch(search.id)).latestSearchRunId).toBe(
      first.searchRun.id,
    );
  });

  it("returns the original run when the key is replayed after the criteria changed", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);
    const first = await success(await runNow(search.id), QUEUED, ranSchema);
    await editCriteria(search.id);

    const replay = await success(await runNow(search.id), QUEUED, ranSchema);

    expect(replay.searchRun.id).toBe(first.searchRun.id);
    expect(replay.searchRun.criteriaVersion).toBe(1);
  });

  async function editCriteria(searchId: string) {
    const { PATCH } = createSavedSearchHandlers(
      routeDeps(kit, kit.users.userA.headers()),
    );
    const response = await PATCH(
      apiRequest(`/${searchId}`, {
        method: "PATCH",
        body: { criteria: OTHER_CRITERIA_INPUT, expectedCriteriaVersion: 1 },
      }),
      searchContext(searchId),
    );
    expect(response.status).toBe(200);
  }

  it("keeps a key's runs separate per search", async () => {
    const { userA } = kit.users;
    const first = await createOwnedSearch(userA.id);
    const second = await createOwnedSearch(userA.id);

    const firstRun = await success(await runNow(first.id), QUEUED, ranSchema);
    const secondRun = await success(await runNow(second.id), QUEUED, ranSchema);

    expect(secondRun.searchRun.id).not.toBe(firstRun.searchRun.id);
    expect(await findRunsOf(first.id)).toHaveLength(1);
    expect(await findRunsOf(second.id)).toHaveLength(1);
  });

  it("creates a new run for a new key", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);
    await success(await runNow(search.id), QUEUED, ranSchema);

    await success(
      await runNow(search.id, { key: OTHER_KEY }),
      QUEUED,
      ranSchema,
    );

    expect(await findRunsOf(search.id)).toHaveLength(2);
  });

  it.each(["paused", "archived"] as const)(
    "answers 409 SEARCH_NOT_ACTIVE for a %s search and creates no run",
    async (status) => {
      const search = await createOwnedSearch(kit.users.userA.id, { status });

      const body = await failure(await runNow(search.id), 409);

      expect(body.error.code).toBe("SEARCH_NOT_ACTIVE");
      expect(await findRunsOf(search.id)).toEqual([]);
    },
  );

  it("answers 429 RATE_LIMITED with Retry-After when the person's limit is used up and creates no run", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);
    const limit = limiter({
      status: "limited",
      retryAfterSeconds: RETRY_AFTER_SECONDS,
    });

    const response = await runNow(search.id, { limit });

    const body = await failure(response, 429);
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(response.headers.get("retry-after")).toBe(
      String(RETRY_AFTER_SECONDS),
    );
    expect(await findRunsOf(search.id)).toEqual([]);
  });

  it("answers 422 naming the Idempotency-Key field when the header is missing", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);

    const body = await failure(await runNow(search.id, { key: null }), 422);

    expect(body.error.details).toEqual([
      { field: "Idempotency-Key", message: expect.any(String) },
    ]);
    expect(await findRunsOf(search.id)).toEqual([]);
  });

  it("answers 401 UNAUTHENTICATED for a signed-out visitor and creates no run", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);

    const body = await failure(
      await runNow(search.id, { headers: signedOut() }),
      401,
    );

    expect(body.error.code).toBe("UNAUTHENTICATED");
    expect(await findRunsOf(search.id)).toEqual([]);
  });

  it("answers 403 INVALID_ORIGIN for a cross-site request and creates no run", async () => {
    const search = await createOwnedSearch(kit.users.userA.id);

    const body = await failure(
      await runNow(search.id, { origin: "https://evil.example" }),
      403,
    );

    expect(body.error.code).toBe("INVALID_ORIGIN");
    expect(await findRunsOf(search.id)).toEqual([]);
  });
});
