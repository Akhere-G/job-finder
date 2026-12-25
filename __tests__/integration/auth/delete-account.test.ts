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
import { applications } from "../../../db/application-schema";
import { accounts, sessions, users } from "../../../db/auth-schema";
import { profiles } from "../../../db/profile-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { jobMatches, searchRuns } from "../../../db/search-run-schema";
import { userActivityDays } from "../../../db/activity-schema";
import { recordActivityDay } from "../../../lib/accounts/record-activity-day";
import { accountFactories } from "../db/account-factories";
import { emptyTables, endConnection, testDb } from "../db";
import {
  MISSING_ID,
  NOW,
  createFreshBoard,
  createJob,
  createSavedSearch,
  hoursFrom,
  insertMatch,
  insertRun,
} from "../db/search-run-fixtures";
import {
  PASSWORD,
  cookiesFrom,
  createAuthHarness,
  type AuthHarness,
} from "./auth-harness";
import { captureLogs } from "./capture-logs";
import { createSignedInUsers, type SignedInUsers } from "./signed-in-users";

const EVIL_ORIGIN = "https://evil.example";
const STALE_SESSION_HOURS = 2;
const GOOGLE_EMAIL = "google-only@example.com";

const errorSchema = z.object({ code: z.string() });

const accountsFactory = accountFactories(testDb);

describe("deleting an account", () => {
  let harness: AuthHarness;
  let people: SignedInUsers;
  let jobId: string;

  beforeEach(async () => {
    runIds.clear();
    await emptyTables();
    harness = await createAuthHarness();
    people = await createSignedInUsers(harness);
    const board = await createFreshBoard();
    jobId = (await createJob(board.id)).id;
  });

  afterEach(async () => {
    await harness.flush();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(endConnection);

  const runIds = new Map<string, string>();

  async function giveDataTo(userId: string) {
    await accountsFactory.profiles.create({ userId });
    const search = await createSavedSearch({ userId });
    const run = await insertRun(search.id);
    runIds.set(userId, run.id);
    await insertMatch(run.id, jobId);
    await testDb.insert(applications).values({
      userId,
      jobId,
      status: "applied",
      reviewState: "opened",
      statusChangedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await recordActivityDay(testDb, userId, NOW);
  }

  async function rowsOf(userId: string) {
    const runId = runIds.get(userId) ?? MISSING_ID;
    return {
      users: await testDb.select().from(users).where(eq(users.id, userId)),
      sessions: await testDb
        .select()
        .from(sessions)
        .where(eq(sessions.userId, userId)),
      accounts: await testDb
        .select()
        .from(accounts)
        .where(eq(accounts.userId, userId)),
      profiles: await testDb
        .select()
        .from(profiles)
        .where(eq(profiles.userId, userId)),
      savedSearches: await testDb
        .select()
        .from(savedSearches)
        .where(eq(savedSearches.userId, userId)),
      runs: await testDb
        .select()
        .from(searchRuns)
        .where(eq(searchRuns.id, runId)),
      matches: await testDb
        .select()
        .from(jobMatches)
        .where(eq(jobMatches.searchRunId, runId)),
      applications: await testDb
        .select()
        .from(applications)
        .where(eq(applications.userId, userId)),
      activityDays: await testDb
        .select()
        .from(userActivityDays)
        .where(eq(userActivityDays.userId, userId)),
    };
  }

  async function catalogueCounts() {
    return {
      employers: (await testDb.query.employers.findMany()).length,
      boards: (await testDb.query.employerBoards.findMany()).length,
      jobs: (await testDb.query.jobs.findMany()).length,
    };
  }

  function deleteAccount(
    cookie: string,
    body: object = { password: PASSWORD },
    origin?: string,
  ) {
    return harness.post("/delete-user", body, { cookie, origin });
  }

  async function errorCode(response: Response) {
    return errorSchema.parse(await response.json()).code;
  }

  it("removes everything the user owns and nothing of anyone else's or the shared catalogue", async () => {
    await giveDataTo(people.userA.id);
    await giveDataTo(people.userB.id);
    const catalogueBefore = await catalogueCounts();
    const otherBefore = await rowsOf(people.userB.id);

    const response = await deleteAccount(people.userA.cookie);

    expect(response.status).toBe(200);
    const after = await rowsOf(people.userA.id);
    for (const [table, rows] of Object.entries(after)) {
      expect({ table, rows }).toEqual({ table, rows: [] });
    }
    expect(await rowsOf(people.userB.id)).toEqual(otherBefore);
    expect(await catalogueCounts()).toEqual(catalogueBefore);
  });

  it("signs the person out everywhere", async () => {
    await deleteAccount(people.userA.cookie);

    expect(await harness.sessionFor(people.userA.cookie)).toBeNull();
  });

  it("refuses a request from another site and keeps the account", async () => {
    await giveDataTo(people.userA.id);

    const response = await deleteAccount(
      people.userA.cookie,
      { password: PASSWORD },
      EVIL_ORIGIN,
    );

    expect(response.status).toBe(403);
    expect((await rowsOf(people.userA.id)).users).toHaveLength(1);
    expect((await rowsOf(people.userA.id)).applications).toHaveLength(1);
  });

  it("keeps the account when the password is wrong", async () => {
    const response = await deleteAccount(people.userA.cookie, {
      password: "not-the-password",
    });

    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("INVALID_PASSWORD");
    expect((await rowsOf(people.userA.id)).users).toHaveLength(1);
  });

  it("asks for a recent sign-in when there is no password and the session is no longer fresh", async () => {
    await testDb
      .update(sessions)
      .set({ createdAt: hoursFrom(new Date(), -STALE_SESSION_HOURS) })
      .where(eq(sessions.userId, people.userA.id));

    const response = await deleteAccount(people.userA.cookie, {});

    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("SESSION_EXPIRED");
    expect((await rowsOf(people.userA.id)).users).toHaveLength(1);
  });

  it("deletes a Google-only account from a freshly signed-in session", async () => {
    const { response: signedIn } = await harness.signInWithGoogle(
      { email: GOOGLE_EMAIL, email_verified: true },
      { requestSignUp: true },
    );
    const cookie = cookiesFrom(signedIn);

    const response = await deleteAccount(cookie, {});

    expect(response.status).toBe(200);
    const remaining = await testDb
      .select()
      .from(users)
      .where(eq(users.email, GOOGLE_EMAIL));
    expect(remaining).toEqual([]);
  });

  it("logs the deletion with the user ID and without the email address", async () => {
    const readLogs = captureLogs();

    await deleteAccount(people.userA.cookie);

    const logs = readLogs();
    expect(logs).toContain("ACCOUNT_DELETED");
    expect(logs).toContain(people.userA.id);
    expect(logs).not.toContain(people.userA.email);
  });
});
