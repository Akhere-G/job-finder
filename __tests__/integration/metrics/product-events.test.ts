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
import { users } from "../../../db/auth-schema";
import { eq } from "drizzle-orm";
import { createOnboardingHandler } from "../../../lib/accounts/onboarding-route";
import { createApplicationHandlers } from "../../../lib/applications/applications-routes";
import { createSavedSearchHandler } from "../../../lib/searches/create-saved-search-route";
import { BASE_URL, createAuthHarness } from "../auth/auth-harness";
import {
  applicationContext,
  applicationDeps,
  applicationRequest,
  startRouteKit,
  stopRouteKit,
  type RouteKit,
} from "../applications/route-kit";
import { routeDeps } from "../searches/route-kit";
import { emptyTables, endConnection, testDb } from "../db";
import { CRITERIA_INPUT, PROFILE_INPUT } from "../db/onboarding-fixtures";

const eventSchema = z.strictObject({ event: z.string(), userId: z.uuid() });

function recordEvents() {
  const spy = vi.spyOn(console, "info").mockImplementation(() => {});
  return (name?: string) =>
    spy.mock.calls
      .map(([line]) => {
        try {
          return eventSchema.safeParse(JSON.parse(String(line)));
        } catch {
          return undefined;
        }
      })
      .flatMap((parsed) => (parsed?.success ? [parsed.data] : []))
      .filter((event) => name === undefined || event.event === name);
}

describe("product events", () => {
  beforeEach(emptyTables);
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  afterAll(endConnection);

  it("logs a sign-up with the user ID and nothing else", async () => {
    const events = recordEvents();
    const harness = await createAuthHarness();

    await harness.signUp("new-person@example.com");

    const [created] = await testDb
      .select()
      .from(users)
      .where(eq(users.email, "new-person@example.com"));
    expect(events("sign_up")).toEqual([
      { event: "sign_up", userId: created.id },
    ]);
    expect(JSON.stringify(events())).not.toContain("new-person@example.com");
  });

  describe("after sign-up", () => {
    let kit: RouteKit;

    beforeEach(async () => {
      kit = await startRouteKit();
    });

    afterEach(() => stopRouteKit(kit));

    function saveApplication(body: unknown) {
      const { PUT } = createApplicationHandlers(
        applicationDeps(kit, kit.users.userA.headers()),
      );
      return PUT(
        applicationRequest(`/${kit.jobId}`, { method: "PUT", body }),
        applicationContext(kit.jobId),
      );
    }

    function post(
      handler: (request: Request) => Promise<Response>,
      path: string,
      body: unknown,
      key: string,
    ) {
      return handler(
        new Request(`${BASE_URL}${path}`, {
          method: "POST",
          headers: {
            origin: BASE_URL,
            "content-type": "application/json",
            "idempotency-key": key,
          },
          body: JSON.stringify(body),
        }),
      );
    }

    it("logs a status change once, and not a repeat, a review-state change or a plain save", async () => {
      const events = recordEvents();

      await saveApplication({ reviewState: "saved" });
      await saveApplication({ status: "applied" });
      await saveApplication({ status: "applied" });
      await saveApplication({ reviewState: "dismissed" });

      expect(events("application_status_changed")).toEqual([
        { event: "application_status_changed", userId: kit.users.userA.id },
      ]);

      await saveApplication({ status: "user_withdrew" });
      expect(events("application_status_changed")).toHaveLength(2);
    });

    it("logs a saved search once, and not again when the same request is replayed", async () => {
      const events = recordEvents();
      const handler = createSavedSearchHandler(
        routeDeps(kit, kit.users.userA.headers()),
      );
      const body = { criteria: CRITERIA_INPUT };

      await post(handler, "/api/saved-searches", body, "search-key-1");
      await post(handler, "/api/saved-searches", body, "search-key-1");

      expect(events("search_saved")).toEqual([
        { event: "search_saved", userId: kit.users.userA.id },
      ]);
    });

    it("logs onboarding completed once, and not again when the same request is replayed", async () => {
      const events = recordEvents();
      const handler = createOnboardingHandler(
        routeDeps(kit, kit.users.userA.headers()),
      );
      const body = { criteria: CRITERIA_INPUT, profile: PROFILE_INPUT };

      await post(handler, "/api/onboarding", body, "onboarding-key-1");
      await post(handler, "/api/onboarding", body, "onboarding-key-1");

      expect(events("onboarding_completed")).toEqual([
        { event: "onboarding_completed", userId: kit.users.userA.id },
      ]);
    });
  });
});
