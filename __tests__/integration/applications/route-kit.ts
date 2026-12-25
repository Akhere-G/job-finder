import { and, eq } from "drizzle-orm";
import * as z from "zod";
import { applications } from "../../../db/application-schema";
import {
  APPLICATION_STATUSES,
  REVIEW_STATES,
} from "../../../lib/domain/application-transitions";
import { BASE_URL } from "../auth/auth-harness";
import { testDb } from "../db";
import { NOW, createJob } from "../db/search-run-fixtures";
import type { RouteKit } from "../searches/route-kit";

export {
  failure,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
} from "../searches/route-kit";
export type { RouteKit } from "../searches/route-kit";

export const APPLICATIONS_URL = `${BASE_URL}/api/applications`;
export const NOT_A_UUID = "not-a-uuid";
export const MAX_BODY_BYTES = 8 * 1024;

export function applicationDeps(
  kit: RouteKit,
  headers: Headers,
  now: () => Date = () => NOW,
) {
  return {
    db: testDb,
    now,
    authenticate: kit.authenticator.as(headers),
    trustedOrigin: BASE_URL,
  };
}

export function applicationContext(jobId: string) {
  return { params: Promise.resolve({ jobId }) };
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  rawBody?: string;
  origin?: string;
};

export function applicationRequest(
  path: string,
  { method = "GET", body, rawBody, origin = BASE_URL }: RequestOptions = {},
): Request {
  const headers = new Headers({ origin });
  const hasBody = body !== undefined || rawBody !== undefined;
  if (hasBody) headers.set("content-type", "application/json");
  return new Request(`${APPLICATIONS_URL}${path}`, {
    method,
    headers,
    body: hasBody ? (rawBody ?? JSON.stringify(body)) : undefined,
  });
}

export async function createJobs(
  kit: RouteKit,
  count: number,
): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const job = await createJob(kit.boardId, { title: `Extra job ${index}` });
    ids.push(job.id);
  }
  return ids;
}

export async function insertApplication(
  userId: string,
  jobId: string,
  overrides: Partial<typeof applications.$inferInsert> = {},
) {
  const [created] = await testDb
    .insert(applications)
    .values({
      userId,
      jobId,
      statusChangedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
      ...overrides,
    })
    .returning();
  return created;
}

export async function touchApplication(
  userId: string,
  jobId: string,
  updatedAt: Date,
): Promise<void> {
  await testDb
    .update(applications)
    .set({ updatedAt })
    .where(and(eq(applications.userId, userId), eq(applications.jobId, jobId)));
}

export async function removeApplication(
  userId: string,
  jobId: string,
): Promise<void> {
  await testDb
    .delete(applications)
    .where(and(eq(applications.userId, userId), eq(applications.jobId, jobId)));
}

export async function findApplication(userId: string, jobId: string) {
  const [found] = await testDb
    .select()
    .from(applications)
    .where(and(eq(applications.userId, userId), eq(applications.jobId, jobId)));
  return found;
}

export async function findApplicationsOf(userId: string) {
  return testDb
    .select()
    .from(applications)
    .where(eq(applications.userId, userId));
}

export const applicationSchema = z.object({
  jobId: z.uuid(),
  status: z.enum(APPLICATION_STATUSES).nullable(),
  reviewState: z.enum(REVIEW_STATES),
  appliedAt: z.iso.datetime().nullable(),
  statusChangedAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  jobClosed: z.boolean(),
});

export const listedApplicationSchema = applicationSchema.extend({
  title: z.string().min(1),
  company: z.object({ id: z.uuid(), name: z.string().min(1) }),
  location: z.string().nullable(),
  salary: z
    .object({
      min: z.number(),
      max: z.number(),
      currency: z.string(),
      period: z.string(),
    })
    .nullable(),
  applyUrl: z.url().nullable(),
  lastCheckedAt: z.iso.datetime(),
});
