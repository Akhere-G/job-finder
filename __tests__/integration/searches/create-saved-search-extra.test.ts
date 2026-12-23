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
import { createSavedSearchHandler } from "../../../lib/searches/create-saved-search-route";
import { BASE_URL } from "../auth/auth-harness";
import { captureLogs } from "../auth/capture-logs";
import { emptyTables, endConnection, testDb } from "../db";
import { CRITERIA_INPUT, allRuns } from "../db/onboarding-fixtures";
import { NOW } from "../db/search-run-fixtures";
import { executingDispatcher } from "../db/search-run-dispatchers";

const DATABASE_ERROR_TEXT = "connection refused by 10.0.0.5:5432";

const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string().min(1) }),
  meta: z.object({ requestId: z.string().min(1) }),
});

describe("POST /api/saved-searches when authentication cannot reach the database", () => {
  beforeEach(async () => {
    await emptyTables();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(endConnection);

  it("answers 503 DATABASE_UNAVAILABLE in the standard envelope without error text and creates nothing", async () => {
    const logged = captureLogs();
    const handler = createSavedSearchHandler({
      db: testDb,
      now: () => NOW,
      dispatchSearchRun: executingDispatcher().dispatchSearchRun,
      authenticate: async () => {
        throw new Error(DATABASE_ERROR_TEXT);
      },
      trustedOrigin: BASE_URL,
    });

    const response = await handler(
      new Request(`${BASE_URL}/api/saved-searches`, {
        method: "POST",
        headers: new Headers({
          "content-type": "application/json",
          origin: BASE_URL,
          "idempotency-key": "create-search-extra-key",
        }),
        body: JSON.stringify({ criteria: CRITERIA_INPUT }),
      }),
    );

    expect(response.status).toBe(503);
    const body = errorSchema.parse(await response.json());
    expect(body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
    expect(JSON.stringify(body)).not.toContain(DATABASE_ERROR_TEXT);
    expect(logged()).not.toContain(DATABASE_ERROR_TEXT);
    expect(await allRuns()).toEqual([]);
  });
});
