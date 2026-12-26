import { expect, vi } from "vitest";
import * as z from "zod";
import { BASE_URL, createAuthHarness, type AuthHarness } from "./auth-harness";
import { createAuthenticator } from "./authenticator";
import { createSignedInUsers, type SignedInUsers } from "./signed-in-users";
import { emptyTables, testDb } from "../db";
import { NOW, createFreshBoard, createJob } from "../db/job-fixtures";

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

export function routeDeps(kit: RouteKit, headers: Headers) {
  return {
    db: testDb,
    now: () => NOW,
    authenticate: kit.authenticator.as(headers),
    trustedOrigin: BASE_URL,
  };
}

export function signedOut(): Headers {
  return new Headers({ origin: BASE_URL });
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
