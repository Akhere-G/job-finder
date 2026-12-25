import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { applications } from "../../../db/application-schema";
import { users } from "../../../db/auth-schema";
import { notifications } from "../../../db/notification-schema";
import { profiles } from "../../../db/profile-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { jobMatches, searchRuns } from "../../../db/search-run-schema";
import { createProfileHandlers } from "../../../lib/accounts/profile-route";
import { createOnboardingHandler } from "../../../lib/accounts/onboarding-route";
import { createSettingsHandlers } from "../../../lib/accounts/settings-route";
import {
  createApplicationHandlers,
  createApplicationsListHandler,
} from "../../../lib/applications/applications-routes";
import { createImportSavedJobsHandler } from "../../../lib/applications/import-saved-jobs-route";
import { createCheckInHandlers } from "../../../lib/check-ins/check-in-routes";
import { createCvImportHandler } from "../../../lib/cv/cv-import-route";
import { createNotificationsHandlers } from "../../../lib/notifications/notifications-routes";
import { createUnsubscribeHandler } from "../../../lib/notifications/unsubscribe-route";
import { createSavedSearchHandler } from "../../../lib/searches/create-saved-search-route";
import {
  createRunDetailHandler,
  createRunHandlers,
} from "../../../lib/searches/run-routes";
import {
  createListSavedSearchesHandler,
  createSavedSearchHandlers,
} from "../../../lib/searches/saved-search-routes";
import {
  applicationContext,
  applicationDeps,
  insertApplication,
} from "../applications/route-kit";
import { BASE_URL } from "../auth/auth-harness";
import { endConnection, testDb } from "../db";
import { recordNotification } from "../db/digest-fixtures";
import { CRITERIA_INPUT, PROFILE_INPUT } from "../db/onboarding-fixtures";
import { PROFILE_DETAILS, seedProfileDetails } from "../db/profile-fixtures";
import { NOW, insertMatch, insertRun } from "../db/search-run-fixtures";
import {
  OTHER_CRITERIA_INPUT,
  createOwnedSearch,
  failure,
  limiter,
  pointToLatestRun,
  routeDeps,
  runContext,
  searchContext,
  startRouteKit,
  stopRouteKit,
  type RouteKit,
} from "../searches/route-kit";

vi.mock("server-only", () => ({}));

const API_ROOT = path.join(process.cwd(), "app", "api");
const AUTH_ROUTE_FOLDER = "auth";
const EVIL_ORIGIN = "https://evil.example";
const MATRIX_KEY = "v2-matrix-key";
const OWNER_SEARCH_NAME = "Private search of user A";
const OWNER_SUMMARY = "Private career summary of user A";
const DIGEST_DATE = "2026-12-20";
const DAY_MS = 24 * 60 * 60 * 1000;
const APPLIED_DAYS_AGO = 20;
const UNSUBSCRIBE_SECRET = "matrix-unsubscribe-secret-0123456789abcdef";
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

type Method = (typeof HTTP_METHODS)[number];

type World = {
  searchId: string;
  runId: string;
  jobId: string;
  notificationId: string;
};

type CallContext = {
  kit: RouteKit;
  headers: Headers;
  origin: string;
  world: World;
  body?: unknown;
};

type OtherUserOutcome = {
  status: number;
  code?: string;
  emptyList?: string;
};

type MatrixRow = {
  route: string;
  method: Method;
  call: (context: CallContext) => Promise<Response>;
  otherUser: OtherUserOutcome;
  invalidBody?: unknown;
};

type PublicRoute = { route: string; method: Method; reason: string };

function daysBefore(instant: Date, days: number): Date {
  return new Date(instant.getTime() - days * DAY_MS);
}

function send(
  { origin, body }: CallContext,
  url: string,
  method: Method,
  defaultBody?: unknown,
): Request {
  const payload = body ?? defaultBody;
  const headers = new Headers({
    origin,
    "idempotency-key": MATRIX_KEY,
  });
  if (payload !== undefined) headers.set("content-type", "application/json");
  return new Request(url, {
    method,
    headers,
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
}

const APPLICATIONS_URL = `${BASE_URL}/api/applications`;
const CHECK_INS_URL = `${BASE_URL}/api/check-ins`;
const NOTIFICATIONS_URL = `${BASE_URL}/api/notifications`;
const SEARCHES_URL = `${BASE_URL}/api/saved-searches`;

function runHandlers(context: CallContext) {
  return createRunHandlers({
    ...routeDeps(context.kit, context.headers),
    checkRunNowLimit: limiter().checkRunNowLimit,
  });
}

function checkInHandlers(context: CallContext) {
  return createCheckInHandlers({
    ...applicationDeps(context.kit, context.headers),
    enabled: true,
  });
}

function profileHandlers(context: CallContext) {
  return createProfileHandlers({
    ...routeDeps(context.kit, context.headers),
    runTodaysMatch: async () => null,
  });
}

function notificationContext(notificationId: string) {
  return { params: Promise.resolve({ notificationId }) };
}

const PUBLIC_ROUTES: PublicRoute[] = [
  {
    route: "cv-imports/route.ts",
    method: "POST",
    reason: "guests may import a CV; it reads and stores no account data",
  },
  {
    route: "unsubscribe/route.ts",
    method: "GET",
    reason: "the signed token in the email link is the credential",
  },
];

const MATRIX: MatrixRow[] = [
  {
    route: "applications/route.ts",
    method: "GET",
    otherUser: { status: 200, emptyList: "applications" },
    call: (c) =>
      createApplicationsListHandler(applicationDeps(c.kit, c.headers))(
        send(c, APPLICATIONS_URL, "GET"),
      ),
  },
  {
    route: "applications/[jobId]/route.ts",
    method: "PUT",
    otherUser: { status: 201 },
    invalidBody: { score: 99 },
    call: (c) =>
      createApplicationHandlers(applicationDeps(c.kit, c.headers)).PUT(
        send(c, `${APPLICATIONS_URL}/${c.world.jobId}`, "PUT", {
          reviewState: "dismissed",
        }),
        applicationContext(c.world.jobId),
      ),
  },
  {
    route: "applications/[jobId]/route.ts",
    method: "DELETE",
    otherUser: { status: 404, code: "APPLICATION_NOT_FOUND" },
    call: (c) =>
      createApplicationHandlers(applicationDeps(c.kit, c.headers)).DELETE(
        send(c, `${APPLICATIONS_URL}/${c.world.jobId}`, "DELETE"),
        applicationContext(c.world.jobId),
      ),
  },
  {
    route: "check-ins/route.ts",
    method: "GET",
    otherUser: { status: 200, emptyList: "checkIns" },
    call: (c) => checkInHandlers(c).GET(),
  },
  {
    route: "check-ins/answers/route.ts",
    method: "POST",
    otherUser: { status: 404, code: "APPLICATION_NOT_FOUND" },
    invalidBody: { jobId: "not-a-uuid", answer: "interview" },
    call: (c) =>
      checkInHandlers(c).answer(
        send(c, `${CHECK_INS_URL}/answers`, "POST", {
          jobId: c.world.jobId,
          answer: "rejected",
        }),
      ),
  },
  {
    route: "check-ins/snooze/route.ts",
    method: "POST",
    otherUser: { status: 200 },
    call: (c) =>
      checkInHandlers(c).snooze(send(c, `${CHECK_INS_URL}/snooze`, "POST")),
  },
  {
    route: "imports/saved-jobs/route.ts",
    method: "POST",
    otherUser: { status: 200 },
    invalidBody: { jobIds: "not-a-list" },
    call: (c) =>
      createImportSavedJobsHandler(applicationDeps(c.kit, c.headers))(
        send(c, `${BASE_URL}/api/imports/saved-jobs`, "POST", {
          jobIds: [c.world.jobId],
        }),
      ),
  },
  {
    route: "notifications/route.ts",
    method: "GET",
    otherUser: { status: 200, emptyList: "notifications" },
    call: (c) =>
      createNotificationsHandlers(applicationDeps(c.kit, c.headers)).GET(
        send(c, NOTIFICATIONS_URL, "GET"),
      ),
  },
  {
    route: "notifications/[notificationId]/route.ts",
    method: "PATCH",
    otherUser: { status: 404, code: "NOTIFICATION_NOT_FOUND" },
    invalidBody: { read: false },
    call: (c) =>
      createNotificationsHandlers(applicationDeps(c.kit, c.headers)).PATCH(
        send(c, `${NOTIFICATIONS_URL}/${c.world.notificationId}`, "PATCH", {
          read: true,
        }),
        notificationContext(c.world.notificationId),
      ),
  },
  {
    route: "onboarding/route.ts",
    method: "POST",
    otherUser: { status: 201 },
    invalidBody: {
      criteria: CRITERIA_INPUT,
      profile: PROFILE_INPUT,
      unexpected: true,
    },
    call: (c) =>
      createOnboardingHandler(routeDeps(c.kit, c.headers))(
        send(c, `${BASE_URL}/api/onboarding`, "POST", {
          criteria: CRITERIA_INPUT,
          profile: PROFILE_INPUT,
        }),
      ),
  },
  {
    route: "profile/route.ts",
    method: "GET",
    otherUser: { status: 404, code: "PROFILE_NOT_FOUND" },
    call: (c) =>
      profileHandlers(c).GET(send(c, `${BASE_URL}/api/profile`, "GET")),
  },
  {
    route: "profile/route.ts",
    method: "PUT",
    otherUser: { status: 201 },
    invalidBody: { ...PROFILE_DETAILS, expectedVersion: -1 },
    call: (c) =>
      profileHandlers(c).PUT(
        send(c, `${BASE_URL}/api/profile`, "PUT", {
          ...PROFILE_DETAILS,
          expectedVersion: 0,
        }),
      ),
  },
  {
    route: "saved-searches/route.ts",
    method: "GET",
    otherUser: { status: 200, emptyList: "savedSearches" },
    call: (c) =>
      createListSavedSearchesHandler(routeDeps(c.kit, c.headers))(
        send(c, SEARCHES_URL, "GET"),
      ),
  },
  {
    route: "saved-searches/route.ts",
    method: "POST",
    otherUser: { status: 201 },
    invalidBody: { criteria: { ...OTHER_CRITERIA_INPUT, roles: 5 } },
    call: (c) =>
      createSavedSearchHandler(routeDeps(c.kit, c.headers))(
        send(c, SEARCHES_URL, "POST", { criteria: OTHER_CRITERIA_INPUT }),
      ),
  },
  {
    route: "saved-searches/[searchId]/route.ts",
    method: "GET",
    otherUser: { status: 404, code: "SEARCH_NOT_FOUND" },
    call: (c) =>
      createSavedSearchHandlers(routeDeps(c.kit, c.headers)).GET(
        send(c, `${SEARCHES_URL}/${c.world.searchId}`, "GET"),
        searchContext(c.world.searchId),
      ),
  },
  {
    route: "saved-searches/[searchId]/route.ts",
    method: "PATCH",
    otherUser: { status: 404, code: "SEARCH_NOT_FOUND" },
    invalidBody: { unexpected: true },
    call: (c) =>
      createSavedSearchHandlers(routeDeps(c.kit, c.headers)).PATCH(
        send(c, `${SEARCHES_URL}/${c.world.searchId}`, "PATCH", {
          name: "Taken over",
        }),
        searchContext(c.world.searchId),
      ),
  },
  {
    route: "saved-searches/[searchId]/route.ts",
    method: "DELETE",
    otherUser: { status: 404, code: "SEARCH_NOT_FOUND" },
    call: (c) =>
      createSavedSearchHandlers(routeDeps(c.kit, c.headers)).DELETE(
        send(c, `${SEARCHES_URL}/${c.world.searchId}`, "DELETE"),
        searchContext(c.world.searchId),
      ),
  },
  {
    route: "saved-searches/[searchId]/runs/route.ts",
    method: "GET",
    otherUser: { status: 404, code: "SEARCH_NOT_FOUND" },
    call: (c) =>
      runHandlers(c).GET(
        send(c, `${SEARCHES_URL}/${c.world.searchId}/runs`, "GET"),
        searchContext(c.world.searchId),
      ),
  },
  {
    route: "saved-searches/[searchId]/runs/route.ts",
    method: "POST",
    otherUser: { status: 404, code: "SEARCH_NOT_FOUND" },
    call: (c) =>
      runHandlers(c).POST(
        send(c, `${SEARCHES_URL}/${c.world.searchId}/runs`, "POST"),
        searchContext(c.world.searchId),
      ),
  },
  {
    route: "saved-searches/[searchId]/runs/[runId]/route.ts",
    method: "GET",
    otherUser: { status: 404, code: "SEARCH_NOT_FOUND" },
    call: (c) =>
      createRunDetailHandler(routeDeps(c.kit, c.headers))(
        send(
          c,
          `${SEARCHES_URL}/${c.world.searchId}/runs/${c.world.runId}`,
          "GET",
        ),
        runContext(c.world.searchId, c.world.runId),
      ),
  },
  {
    route: "settings/route.ts",
    method: "GET",
    otherUser: { status: 200 },
    call: (c) =>
      createSettingsHandlers(applicationDeps(c.kit, c.headers)).GET(
        send(c, `${BASE_URL}/api/settings`, "GET"),
      ),
  },
  {
    route: "settings/route.ts",
    method: "PATCH",
    otherUser: { status: 200 },
    invalidBody: { emailDigestsEnabled: "yes" },
    call: (c) =>
      createSettingsHandlers(applicationDeps(c.kit, c.headers)).PATCH(
        send(c, `${BASE_URL}/api/settings`, "PATCH", {
          emailDigestsEnabled: false,
        }),
      ),
  },
];

const MUTATIONS = MATRIX.filter(({ method }) => method !== "GET");
const BODY_ROWS = MATRIX.filter(({ invalidBody }) => invalidBody !== undefined);

function listApiRouteFiles(): string[] {
  const files = readdirSync(API_ROOT, { recursive: true, encoding: "utf8" });
  const routes: string[] = [];
  for (const file of files) {
    const normalised = file.split(path.sep).join("/");
    if (normalised.split("/")[0] === AUTH_ROUTE_FOLDER) continue;
    if (path.posix.basename(normalised) === "route.ts") routes.push(normalised);
  }
  return routes.sort();
}

function exportedMethods(routeFile: string): string[] {
  const source = readFileSync(path.join(API_ROOT, routeFile), "utf8");
  const found: string[] = [];
  for (const method of HTTP_METHODS) {
    if (new RegExp(`\\b${method}\\b`).test(source)) found.push(method);
  }
  return found;
}

function registeredEntries(): { route: string; method: Method }[] {
  const entries: { route: string; method: Method }[] = [];
  for (const { route, method } of [...MATRIX, ...PUBLIC_ROUTES]) {
    entries.push({ route, method });
  }
  return entries;
}

describe("the isolation matrix covers every API route", () => {
  it("registers every route.ts under app/api except Better Auth", () => {
    const registered = [
      ...new Set(registeredEntries().map(({ route }) => route)),
    ].sort();

    expect(listApiRouteFiles()).toEqual(registered);
  });

  it.each(listApiRouteFiles())(
    "registers exactly the methods that %s exports",
    (routeFile) => {
      const registered: string[] = [];
      for (const entry of registeredEntries()) {
        if (entry.route === routeFile) registered.push(entry.method);
      }

      expect(registered.sort()).toEqual(exportedMethods(routeFile).sort());
    },
  );
});

describe("API routes isolate people", () => {
  let kit: RouteKit;
  let world: World;

  beforeEach(async () => {
    kit = await startRouteKit();
    const { userA } = kit.users;
    const search = await createOwnedSearch(userA.id, {
      name: OWNER_SEARCH_NAME,
    });
    const run = await insertRun(search.id, { status: "complete" });
    await insertMatch(run.id, kit.jobId);
    await pointToLatestRun(search.id, run.id);
    await insertApplication(userA.id, kit.jobId, {
      status: "applied",
      appliedAt: daysBefore(NOW, APPLIED_DAYS_AGO),
      statusChangedAt: daysBefore(NOW, APPLIED_DAYS_AGO),
    });
    await testDb
      .update(users)
      .set({ checkInDueAt: NOW })
      .where(eq(users.id, userA.id));
    await seedProfileDetails(userA.id, { version: 3, onboardedAt: NOW });
    await testDb
      .update(profiles)
      .set({ summary: OWNER_SUMMARY })
      .where(eq(profiles.userId, userA.id));
    const notification = await recordNotification(userA.id, DIGEST_DATE, [
      kit.jobId,
    ]);
    world = {
      searchId: search.id,
      runId: run.id,
      jobId: kit.jobId,
      notificationId: notification.id,
    };
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  async function snapshotOfOwner() {
    const { userA } = kit.users;
    const runs = await testDb
      .select()
      .from(searchRuns)
      .where(eq(searchRuns.savedSearchId, world.searchId))
      .orderBy(searchRuns.id);
    return {
      users: await testDb.select().from(users).where(eq(users.id, userA.id)),
      profiles: await testDb
        .select()
        .from(profiles)
        .where(eq(profiles.userId, userA.id)),
      savedSearches: await testDb
        .select()
        .from(savedSearches)
        .where(eq(savedSearches.userId, userA.id)),
      searchRuns: runs,
      jobMatches: await testDb
        .select()
        .from(jobMatches)
        .where(
          inArray(
            jobMatches.searchRunId,
            runs.map(({ id }) => id),
          ),
        )
        .orderBy(jobMatches.rank),
      applications: await testDb
        .select()
        .from(applications)
        .where(eq(applications.userId, userA.id)),
      notifications: await testDb
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userA.id)),
    };
  }

  async function snapshotOfEverything() {
    return {
      users: await testDb.select().from(users).orderBy(users.id),
      profiles: await testDb.select().from(profiles).orderBy(profiles.userId),
      savedSearches: await testDb
        .select()
        .from(savedSearches)
        .orderBy(savedSearches.id),
      searchRuns: await testDb.select().from(searchRuns).orderBy(searchRuns.id),
      jobMatches: await testDb
        .select()
        .from(jobMatches)
        .orderBy(jobMatches.searchRunId, jobMatches.rank),
      applications: await testDb
        .select()
        .from(applications)
        .orderBy(applications.userId, applications.jobId),
      notifications: await testDb
        .select()
        .from(notifications)
        .orderBy(notifications.id),
    };
  }

  function context(
    headers: Headers,
    overrides: Partial<CallContext> = {},
  ): CallContext {
    return { kit, headers, origin: BASE_URL, world, ...overrides };
  }

  function expectedOwnValue(list: string): string {
    if (list === "savedSearches") return world.searchId;
    if (list === "notifications") return world.notificationId;
    return world.jobId;
  }

  it("lists user A's own records to user A", async () => {
    const lists = MATRIX.filter(({ otherUser }) => otherUser.emptyList);

    for (const row of lists) {
      const response = await row.call(context(kit.users.userA.headers()));
      const body: unknown = await response.json();

      expect(response.status).toBe(200);
      expect(JSON.stringify(body)).toContain(
        expectedOwnValue(row.otherUser.emptyList ?? ""),
      );
    }
  });

  it.each(MATRIX)(
    "answers 401 UNAUTHENTICATED with no-store and changes nothing: $method $route",
    async (row) => {
      const before = await snapshotOfEverything();

      const response = await row.call(
        context(new Headers({ origin: BASE_URL })),
      );

      const body = await failure(response, 401);
      expect(body.error.code).toBe("UNAUTHENTICATED");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await snapshotOfEverything()).toEqual(before);
    },
  );

  it.each(MUTATIONS)(
    "answers 403 INVALID_ORIGIN with no-store to a cross-site origin and changes nothing: $method $route",
    async (row) => {
      const before = await snapshotOfEverything();

      const response = await row.call(
        context(kit.users.userA.headers(), { origin: EVIL_ORIGIN }),
      );

      const body = await failure(response, 403);
      expect(body.error.code).toBe("INVALID_ORIGIN");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await snapshotOfEverything()).toEqual(before);
    },
  );

  it.each(MATRIX)(
    "keeps user A's data from user B and leaves it unchanged: $method $route",
    async (row) => {
      const { userA, userB } = kit.users;
      const before = await snapshotOfOwner();

      const response = await row.call(context(userB.headers()));

      expect(response.status).toBe(row.otherUser.status);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const text = await response.clone().text();
      const body: { error?: { code: string }; data?: Record<string, unknown> } =
        JSON.parse(text);
      if (row.otherUser.code) expect(body.error?.code).toBe(row.otherUser.code);
      if (row.otherUser.emptyList) {
        expect(body.data?.[row.otherUser.emptyList]).toEqual([]);
      }
      for (const privateValue of [
        OWNER_SEARCH_NAME,
        OWNER_SUMMARY,
        userA.id,
        userA.email,
        world.searchId,
        world.runId,
        world.notificationId,
      ]) {
        expect(text).not.toContain(privateValue);
      }
      expect(await snapshotOfOwner()).toEqual(before);
    },
  );

  it.each(BODY_ROWS)(
    "answers 422 INVALID_FIELD with no-store to an invalid body and changes nothing: $method $route",
    async (row) => {
      const before = await snapshotOfEverything();

      const response = await row.call(
        context(kit.users.userA.headers(), { body: row.invalidBody }),
      );

      const body = await failure(response, 422);
      expect(body.error.code).toBe("INVALID_FIELD");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await snapshotOfEverything()).toEqual(before);
    },
  );

  describe("public routes", () => {
    function cvImportHandler() {
      return createCvImportHandler({
        enabled: true,
        trustedOrigin: BASE_URL,
        getUser: async () => null,
        extractSuggestion: async () => {
          throw new Error("A refused request must never reach the model");
        },
        checkLimit: async () => ({ status: "allowed" }),
      });
    }

    function cvImportRequest(origin: string): Request {
      return new Request(`${BASE_URL}/api/cv-imports`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ file: "not a file" }),
      });
    }

    it("refuses a cross-site CV import with 403 INVALID_ORIGIN and no-store", async () => {
      const response = await cvImportHandler()(cvImportRequest(EVIL_ORIGIN));

      const body = await failure(response, 403);
      expect(body.error.code).toBe("INVALID_ORIGIN");
      expect(response.headers.get("cache-control")).toBe("no-store");
    });

    it("answers a CV import without a file with 422 INVALID_FIELD and no-store", async () => {
      const response = await cvImportHandler()(cvImportRequest(BASE_URL));

      const body = await failure(response, 422);
      expect(body.error.code).toBe("INVALID_FIELD");
      expect(response.headers.get("cache-control")).toBe("no-store");
    });

    it("changes nothing for an unsubscribe link with a forged token", async () => {
      const before = await snapshotOfEverything();
      const handler = createUnsubscribeHandler({
        db: testDb,
        now: () => NOW,
        secret: UNSUBSCRIBE_SECRET,
        appUrl: BASE_URL,
      });

      const response = await handler(
        new Request(`${BASE_URL}/api/unsubscribe?token=forged-token`),
      );

      expect(response.headers.get("location")).toBe(
        `${BASE_URL}/unsubscribed?error=invalid`,
      );
      expect(await snapshotOfEverything()).toEqual(before);
    });
  });
});
