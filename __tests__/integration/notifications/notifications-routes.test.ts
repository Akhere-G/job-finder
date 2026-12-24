import { eq } from "drizzle-orm";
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
import {
  notificationDeliveries,
  notifications,
} from "../../../db/notification-schema";
import { createNotificationsHandlers } from "../../../lib/notifications/notifications-routes";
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
import { recordNotification } from "../db/digest-fixtures";
import {
  NOW,
  createFreshBoard,
  createJob,
  createSavedSearch,
} from "../db/search-run-fixtures";

const NOTIFICATIONS_URL = `${BASE_URL}/api/notifications`;
const MISSING_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";

const listSchema = z.object({
  data: z.object({
    notifications: z.array(
      z.strictObject({
        id: z.uuid(),
        savedSearchId: z.uuid(),
        searchName: z.string(),
        digestDate: z.string(),
        jobCount: z.number(),
        deliveryStatus: z.string().nullable(),
        readAt: z.string().nullable(),
        createdAt: z.string(),
      }),
    ),
  }),
});
const errorSchema = z.object({ error: z.object({ code: z.string() }) });

describe("/api/notifications", () => {
  let harness: AuthHarness;
  let users: SignedInUsers;
  let authenticator: ReturnType<typeof createAuthenticator>;

  beforeEach(async () => {
    await emptyTables();
    harness = await createAuthHarness();
    users = await createSignedInUsers(harness);
    authenticator = createAuthenticator(harness, () => NOW);
  });

  afterEach(async () => {
    await authenticator.settle();
    await harness.flush();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(endConnection);

  function handlersFor(headers: Headers) {
    return createNotificationsHandlers({
      db: testDb,
      now: () => NOW,
      authenticate: authenticator.as(headers),
      trustedOrigin: BASE_URL,
    });
  }

  async function list(headers: Headers, query = "") {
    const response = await handlersFor(headers).GET(
      new Request(`${NOTIFICATIONS_URL}${query}`, { headers }),
    );
    return response;
  }

  function markRead(
    headers: Headers,
    id: string,
    body: unknown = { read: true },
    origin = BASE_URL,
  ) {
    return handlersFor(headers).PATCH(
      new Request(`${NOTIFICATIONS_URL}/${id}`, {
        method: "PATCH",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ notificationId: id }) },
    );
  }

  async function digestFor(userId: string, name: string, digestDate: string) {
    const search = await createSavedSearch({ userId, name });
    const board = await createFreshBoard();
    const job = await createJob(board.id);
    const notification = await recordNotification(
      { id: search.id, userId },
      digestDate,
      [job.id],
    );
    await testDb.insert(notificationDeliveries).values({
      notificationId: notification.id,
      channel: "email",
      status: "sent",
    });
    return notification;
  }

  it("lists only the caller's digests, newest first, and filters unread", async () => {
    const older = await digestFor(users.userA.id, "Backend", "2026-12-19");
    const newer = await digestFor(users.userA.id, "Data", "2026-12-20");
    await digestFor(users.userB.id, "Other", "2026-12-20");
    await testDb
      .update(notifications)
      .set({ readAt: NOW })
      .where(eq(notifications.id, older.id));

    const all = listSchema.parse(
      await (await list(users.userA.headers())).json(),
    ).data.notifications;
    const unread = listSchema.parse(
      await (await list(users.userA.headers(), "?unreadOnly=true")).json(),
    ).data.notifications;

    expect(all.map(({ id }) => id)).toEqual([newer.id, older.id]);
    expect(all[0]).toMatchObject({
      searchName: "Data",
      digestDate: "2026-12-20",
      jobCount: 1,
      deliveryStatus: "sent",
      readAt: null,
    });
    expect(unread.map(({ id }) => id)).toEqual([newer.id]);
  });

  it("answers 422 for an unknown unreadOnly value and 401 when signed out", async () => {
    expect((await list(users.userA.headers(), "?unreadOnly=yes")).status).toBe(
      422,
    );
    expect((await list(new Headers({ origin: BASE_URL }))).status).toBe(401);
  });

  it("marks the caller's own digest read and keeps the first read time", async () => {
    const digest = await digestFor(users.userA.id, "Backend", "2026-12-20");

    const response = await markRead(users.userA.headers(), digest.id);
    await markRead(users.userA.headers(), digest.id);

    expect(response.status).toBe(200);
    const [stored] = await testDb
      .select({ readAt: notifications.readAt })
      .from(notifications)
      .where(eq(notifications.id, digest.id));
    expect(stored.readAt).toEqual(NOW);
  });

  it("answers 404 for another user's or a missing digest, 403 cross-site and 422 for a bad body", async () => {
    const digest = await digestFor(users.userA.id, "Backend", "2026-12-20");

    const foreign = await markRead(users.userB.headers(), digest.id);
    const missing = await markRead(users.userA.headers(), MISSING_ID);
    const crossSite = await markRead(
      users.userA.headers(),
      digest.id,
      { read: true },
      "https://evil.example",
    );
    const badBody = await markRead(users.userA.headers(), digest.id, {
      read: false,
    });

    expect(foreign.status).toBe(404);
    expect(errorSchema.parse(await foreign.json()).error.code).toBe(
      "NOTIFICATION_NOT_FOUND",
    );
    expect(missing.status).toBe(404);
    expect(crossSite.status).toBe(403);
    expect(badBody.status).toBe(422);
  });
});
