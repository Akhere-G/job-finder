import { eq } from "drizzle-orm";
import { expect, vi } from "vitest";
import * as z from "zod";
import { savedSearches } from "../../../db/saved-search-schema";
import { searchCriteriaSchema } from "../../../lib/search/criteria";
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
import { emptyTables, testDb } from "../db";
import { executingDispatcher } from "../db/search-run-dispatchers";
import {
  CRITERIA,
  NOW,
  createFreshBoard,
  createJob,
  createSavedSearch,
} from "../db/search-run-fixtures";

type CriteriaInput = z.input<typeof searchCriteriaSchema>;

export const SEARCHES_URL = `${BASE_URL}/api/saved-searches`;
export const SEARCH_CRITERIA_INPUT: CriteriaInput = {
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "remote",
  skills: ["TypeScript"],
};
export const OTHER_CRITERIA_INPUT: CriteriaInput = {
  roles: [{ title: "Data Engineer" }],
  location: "london",
  workMode: "remote",
  skills: ["Python"],
};

export type RouteKit = {
  harness: AuthHarness;
  users: SignedInUsers;
  authenticator: ReturnType<typeof createAuthenticator>;
  boardId: string;
  jobId: string;
};

export async function startRouteKit(): Promise<RouteKit> {
  await emptyTables();
  const harness = await createAuthHarness();
  const users = await createSignedInUsers(harness);
  const authenticator = createAuthenticator(harness, () => NOW);
  const board = await createFreshBoard();
  const job = await createJob(board.id);
  return { harness, users, authenticator, boardId: board.id, jobId: job.id };
}

export async function stopRouteKit(kit: RouteKit): Promise<void> {
  await kit.authenticator.settle();
  await kit.harness.flush();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}

export function routeDeps(
  kit: RouteKit,
  headers: Headers,
  dispatchSearchRun = executingDispatcher().dispatchSearchRun,
) {
  return {
    db: testDb,
    now: () => NOW,
    dispatchSearchRun,
    authenticate: kit.authenticator.as(headers),
    trustedOrigin: BASE_URL,
  };
}

export function signedOut(): Headers {
  return new Headers({ origin: BASE_URL });
}

export function limiter(
  outcome:
    { status: "allowed" } | { status: "limited"; retryAfterSeconds: number } = {
    status: "allowed",
  },
) {
  const checkedUsers: string[] = [];
  return {
    checkedUsers,
    checkRunNowLimit: async (userId: string) => {
      checkedUsers.push(userId);
      return outcome;
    },
  };
}

export function searchContext(searchId: string) {
  return { params: Promise.resolve({ searchId }) };
}

export function runContext(searchId: string, runId: string) {
  return { params: Promise.resolve({ searchId, runId }) };
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  rawBody?: string;
  key?: string | null;
  origin?: string;
};

export function apiRequest(
  path: string,
  {
    method = "GET",
    body,
    rawBody,
    key = null,
    origin = BASE_URL,
  }: RequestOptions = {},
): Request {
  const headers = new Headers({ origin });
  if (key !== null) headers.set("idempotency-key", key);
  const hasBody = body !== undefined || rawBody !== undefined;
  if (hasBody) headers.set("content-type", "application/json");
  return new Request(`${SEARCHES_URL}${path}`, {
    method,
    headers,
    body: hasBody ? (rawBody ?? JSON.stringify(body)) : undefined,
  });
}

export async function createOwnedSearch(
  userId: string,
  overrides: Partial<typeof savedSearches.$inferInsert> = {},
) {
  return createSavedSearch({
    userId,
    criteriaHash: criteriaHash(CRITERIA),
    ...overrides,
  });
}

export async function pointToLatestRun(
  savedSearchId: string,
  searchRunId: string,
): Promise<void> {
  await testDb
    .update(savedSearches)
    .set({ latestSearchRunId: searchRunId })
    .where(eq(savedSearches.id, savedSearchId));
}

export const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().min(1),
    details: z
      .array(z.object({ field: z.string(), message: z.string() }))
      .optional(),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

export const latestRunSchema = z
  .object({
    id: z.uuid(),
    status: z.string(),
    completedAt: z.string().nullable(),
    resultCount: z.number().nullable(),
    partialCoverage: z.boolean(),
  })
  .strict();

export const savedSearchSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  status: z.enum(["active", "paused", "archived"]),
  criteria: z.record(z.string(), z.unknown()),
  criteriaHash: z.string().length(64),
  criteriaVersion: z.number().int(),
  alertsEnabled: z.boolean(),
  latestRun: latestRunSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const runSummarySchema = z.object({
  id: z.uuid(),
  status: z.enum(["pending", "running", "complete", "failed", "superseded"]),
  trigger: z.string(),
  criteriaVersion: z.number().int(),
  requestedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  resultCount: z.number().nullable(),
  partialCoverage: z.boolean(),
});

export async function failure(response: Response, status: number) {
  expect(response.status).toBe(status);
  return errorSchema.parse(await response.json());
}

const envelopeSchema = z.object({
  data: z.unknown(),
  meta: z.object({ requestId: z.string().min(1) }),
});

export async function success<Data>(
  response: Response,
  status: number,
  schema: z.ZodType<Data>,
): Promise<Data> {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const { data, meta } = envelopeSchema.parse(await response.json());
  expect(response.headers.get("x-request-id")).toBe(meta.requestId);
  return schema.parse(data);
}
