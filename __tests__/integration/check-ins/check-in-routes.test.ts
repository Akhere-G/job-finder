import { eq } from "drizzle-orm";
import * as z from "zod";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { users } from "../../../db/auth-schema";
import {
  createCheckInHandlers,
  type CheckInRouteDeps,
} from "../../../lib/check-ins/check-in-routes";
import { BASE_URL } from "../auth/auth-harness";
import { testDb } from "../db";
import { NOW } from "../db/search-run-fixtures";
import {
  createJobs,
  failure,
  findApplication,
  insertApplication,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "../applications/route-kit";

const DAY_MS = 24 * 60 * 60 * 1000;
const CHECK_INS_URL = `${BASE_URL}/api/check-ins`;

function daysFrom(instant: Date, days: number): Date {
  return new Date(instant.getTime() + days * DAY_MS);
}

const checkInsSchema = z.object({
  checkIns: z.array(
    z.object({
      jobId: z.uuid(),
      title: z.string(),
      company: z.object({ id: z.uuid(), name: z.string() }),
      status: z.enum(["applied", "interviewing"]),
      statusChangedAt: z.iso.datetime(),
    }),
  ),
});

const answerSchema = z.object({
  application: z.object({
    jobId: z.uuid(),
    status: z.string().nullable(),
    statusChangedAt: z.iso.datetime(),
  }),
});

let kit: RouteKit;

beforeEach(async () => {
  kit = await startRouteKit();
});
afterEach(() => stopRouteKit(kit));

function handlers(headers: Headers, overrides: Partial<CheckInRouteDeps> = {}) {
  return createCheckInHandlers({
    db: testDb,
    now: () => NOW,
    authenticate: kit.authenticator.as(headers),
    trustedOrigin: BASE_URL,
    enabled: true,
    ...overrides,
  });
}

function request(path: string, body: unknown): Request {
  return new Request(`${CHECK_INS_URL}${path}`, {
    method: "POST",
    headers: { origin: BASE_URL, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function setDueAt(userId: string, dueAt: Date | null) {
  await testDb
    .update(users)
    .set({ checkInDueAt: dueAt })
    .where(eq(users.id, userId));
}

async function dueAtOf(userId: string): Promise<Date | null> {
  const [user] = await testDb
    .select({ checkInDueAt: users.checkInDueAt })
    .from(users)
    .where(eq(users.id, userId));
  return user.checkInDueAt;
}

async function appliedLongAgo(userId: string, jobId: string) {
  await insertApplication(userId, jobId, {
    status: "applied",
    appliedAt: daysFrom(NOW, -20),
    statusChangedAt: daysFrom(NOW, -20),
  });
}

describe("GET /api/check-ins", () => {
  it("lists the due jobs and changes nothing", async () => {
    const { userA } = kit.users;
    await setDueAt(userA.id, NOW);
    await appliedLongAgo(userA.id, kit.jobId);
    const before = await findApplication(userA.id, kit.jobId);

    const { checkIns } = await success(
      await handlers(userA.headers()).GET(),
      200,
      checkInsSchema,
    );

    expect(checkIns.map(({ jobId }) => jobId)).toEqual([kit.jobId]);
    expect(checkIns[0]).toMatchObject({
      status: "applied",
      statusChangedAt: daysFrom(NOW, -20).toISOString(),
    });
    expect(await findApplication(userA.id, kit.jobId)).toEqual(before);
    expect(await dueAtOf(userA.id)).toEqual(NOW);
  });

  it("returns nothing before the due date", async () => {
    const { userA } = kit.users;
    await setDueAt(userA.id, daysFrom(NOW, 1));
    await appliedLongAgo(userA.id, kit.jobId);

    const page = await success(
      await handlers(userA.headers()).GET(),
      200,
      checkInsSchema,
    );

    expect(page.checkIns).toEqual([]);
  });

  it("returns nothing when check-ins are switched off", async () => {
    const { userA } = kit.users;
    await setDueAt(userA.id, NOW);
    await appliedLongAgo(userA.id, kit.jobId);

    const page = await success(
      await handlers(userA.headers(), { enabled: false }).GET(),
      200,
      checkInsSchema,
    );

    expect(page.checkIns).toEqual([]);
  });
});

describe("POST /api/check-ins/answers", () => {
  it("moves an applied job to interviewing, stamps the check-in and logs the change once", async () => {
    const { userA } = kit.users;
    await appliedLongAgo(userA.id, kit.jobId);
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

    const { application } = await success(
      await handlers(userA.headers()).answer(
        request("/answers", { jobId: kit.jobId, answer: "interview" }),
      ),
      200,
      answerSchema,
    );

    expect(application).toMatchObject({
      status: "interviewing",
      statusChangedAt: NOW.toISOString(),
    });
    const stored = await findApplication(userA.id, kit.jobId);
    expect(stored.lastCheckInAt).toEqual(NOW);
    expect(stored.appliedAt).toEqual(daysFrom(NOW, -20));
    const events = info.mock.calls.filter(([line]) =>
      String(line).includes("application_status_changed"),
    );
    expect(events).toHaveLength(1);
  });

  it("only stamps the check-in for no news", async () => {
    const { userA } = kit.users;
    await appliedLongAgo(userA.id, kit.jobId);

    await success(
      await handlers(userA.headers()).answer(
        request("/answers", { jobId: kit.jobId, answer: "no_news" }),
      ),
      200,
      answerSchema,
    );

    expect(await findApplication(userA.id, kit.jobId)).toMatchObject({
      status: "applied",
      statusChangedAt: daysFrom(NOW, -20),
      lastCheckInAt: NOW,
    });
  });

  it("sets the next check-in a week ahead once nothing is left to ask", async () => {
    const { userA } = kit.users;
    const [second] = await createJobs(kit, 1);
    await appliedLongAgo(userA.id, kit.jobId);
    await appliedLongAgo(userA.id, second);
    const answer = (jobId: string) =>
      handlers(userA.headers()).answer(
        request("/answers", { jobId, answer: "no_news" }),
      );

    await answer(kit.jobId);
    expect(await dueAtOf(userA.id)).toBeNull();
    await answer(second);
    expect(await dueAtOf(userA.id)).toEqual(daysFrom(NOW, 7));
  });

  it("answers 422 for an answer that does not fit the current status", async () => {
    const { userA } = kit.users;
    await appliedLongAgo(userA.id, kit.jobId);

    const body = await failure(
      await handlers(userA.headers()).answer(
        request("/answers", { jobId: kit.jobId, answer: "hired" }),
      ),
      422,
    );

    expect(body.error.code).toBe("INVALID_FIELD");
    expect(await findApplication(userA.id, kit.jobId)).toMatchObject({
      status: "applied",
      lastCheckInAt: null,
    });
  });

  it("answers 422 for an unknown answer or extra field", async () => {
    const { userA } = kit.users;
    for (const body of [
      { jobId: kit.jobId, answer: "maybe" },
      { jobId: kit.jobId, answer: "no_news", status: "hired" },
    ]) {
      await failure(
        await handlers(userA.headers()).answer(request("/answers", body)),
        422,
      );
    }
  });

  it("answers 404 for another user's job and leaves it alone", async () => {
    const { userA, userB } = kit.users;
    await appliedLongAgo(userA.id, kit.jobId);

    const body = await failure(
      await handlers(userB.headers()).answer(
        request("/answers", { jobId: kit.jobId, answer: "rejected" }),
      ),
      404,
    );

    expect(body.error.code).toBe("APPLICATION_NOT_FOUND");
    expect(await findApplication(userA.id, kit.jobId)).toMatchObject({
      status: "applied",
    });
  });

  it("answers 404 when check-ins are switched off", async () => {
    const { userA } = kit.users;
    await appliedLongAgo(userA.id, kit.jobId);

    await failure(
      await handlers(userA.headers(), { enabled: false }).answer(
        request("/answers", { jobId: kit.jobId, answer: "rejected" }),
      ),
      404,
    );
  });
});

describe("POST /api/check-ins/snooze", () => {
  it("puts the next check-in a week ahead", async () => {
    const { userA } = kit.users;

    await success(
      await handlers(userA.headers()).snooze(request("/snooze", {})),
      200,
      z.object({ checkInDueAt: z.iso.datetime() }),
    );

    expect(await dueAtOf(userA.id)).toEqual(daysFrom(NOW, 7));
  });

  it("answers 404 when check-ins are switched off", async () => {
    await failure(
      await handlers(kit.users.userA.headers(), { enabled: false }).snooze(
        request("/snooze", {}),
      ),
      404,
    );
  });
});

describe("access", () => {
  it("answers 401 to a signed-out caller on every route", async () => {
    const routes = handlers(signedOut());
    const responses = [
      await routes.GET(),
      await routes.answer(
        request("/answers", { jobId: kit.jobId, answer: "no_news" }),
      ),
      await routes.snooze(request("/snooze", {})),
    ];
    for (const response of responses) await failure(response, 401);
  });

  it("answers 403 to a foreign origin on both POST routes", async () => {
    const routes = handlers(kit.users.userA.headers());
    const foreign = (path: string, body: unknown) =>
      new Request(`${CHECK_INS_URL}${path}`, {
        method: "POST",
        headers: {
          origin: "https://elsewhere.example",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });

    const answer = await failure(
      await routes.answer(
        foreign("/answers", { jobId: kit.jobId, answer: "no_news" }),
      ),
      403,
    );
    const snooze = await failure(
      await routes.snooze(foreign("/snooze", {})),
      403,
    );

    expect([answer.error.code, snooze.error.code]).toEqual([
      "INVALID_ORIGIN",
      "INVALID_ORIGIN",
    ]);
  });
});
