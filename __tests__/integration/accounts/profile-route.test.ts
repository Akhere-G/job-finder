import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { matchRuns } from "../../../db/daily-match-schema";
import { createProfileHandlers } from "../../../lib/accounts/profile-route";
import { londonDate } from "../../../lib/domain/london-date";
import { runTodaysMatch } from "../../../lib/matching/run-todays-match";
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
import {
  PROFILE_DETAILS,
  PROFILE_DETAILS_RESPONSE,
  experiencesOf,
  profilesOf,
  projectsOf,
  seedProfileDetails,
} from "../db/profile-fixtures";
import { NOW } from "../db/job-fixtures";

const EVIL_ORIGIN = "https://evil.example";
const STORED_VERSION = 3;
const ONBOARDED_AT = new Date("2026-12-01T09:00:00.000Z");
const OVER_PROFILE_BODY_LIMIT = 130 * 1024;
const OVER_OLD_BODY_LIMIT = 9 * 1024;
const MAX_DESCRIPTION_LENGTH = 2000;

const profileSchema = z.object({
  data: z.strictObject({
    profile: z.looseObject({ version: z.number() }),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().min(1),
    details: z
      .array(z.object({ field: z.string(), message: z.string() }))
      .optional(),
  }),
  meta: z.object({ requestId: z.string().min(1) }),
});

type PutBody = Record<string, unknown>;
type PutOptions = { origin?: string | null };

describe("/api/profile", () => {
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
    return createProfileHandlers({
      db: testDb,
      now: () => NOW,
      runTodaysMatch: (userId) =>
        runTodaysMatch({ db: testDb, now: () => NOW }, userId),
      authenticate: authenticator.as(headers),
      trustedOrigin: BASE_URL,
    });
  }

  function read(headers: Headers) {
    return handlersFor(headers).GET(
      new Request(`${BASE_URL}/api/profile`, { headers }),
    );
  }

  function update(
    headers: Headers,
    body: PutBody,
    { origin = BASE_URL }: PutOptions = {},
  ) {
    const requestHeaders = new Headers({ "content-type": "application/json" });
    if (origin !== null) requestHeaders.set("origin", origin);
    return handlersFor(headers).PUT(
      new Request(`${BASE_URL}/api/profile`, {
        method: "PUT",
        headers: requestHeaders,
        body: JSON.stringify(body),
      }),
    );
  }

  function seed(userId: string, version = STORED_VERSION) {
    return seedProfileDetails(userId, { version, onboardedAt: ONBOARDED_AT });
  }

  function putBody(overrides: PutBody = {}): PutBody {
    return {
      ...PROFILE_DETAILS,
      expectedVersion: STORED_VERSION,
      ...overrides,
    };
  }

  async function ok(response: Response, status = 200) {
    expect(response.status).toBe(status);
    return profileSchema.parse(await response.json());
  }

  async function failure(response: Response, status: number) {
    expect(response.status).toBe(status);
    return errorSchema.parse(await response.json());
  }

  async function storedState(userId: string) {
    return {
      profiles: await profilesOf(userId),
      experiences: await experiencesOf(userId),
      projects: await projectsOf(userId),
    };
  }

  describe("GET", () => {
    it("returns the whole profile with the years and level worked out from the experience dates", async () => {
      const { userA } = users;
      await seed(userA.id);

      const response = await read(new Headers({ cookie: userA.cookie }));
      const body = await ok(response);

      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-request-id")).toBe(body.meta.requestId);
      expect(body.data.profile).toEqual({
        ...PROFILE_DETAILS_RESPONSE,
        version: STORED_VERSION,
        onboardedAt: ONBOARDED_AT.toISOString(),
      });
      const text = JSON.stringify(body);
      expect(text).not.toContain(userA.id);
      expect(text).not.toContain(userA.email);
    });

    it("answers 404 PROFILE_NOT_FOUND when the person has no profile, and never shows another person's", async () => {
      await seed(users.userA.id);

      const body = await failure(await read(users.userB.headers()), 404);

      expect(body.error.code).toBe("PROFILE_NOT_FOUND");
    });

    it("answers 401 UNAUTHENTICATED for a signed-out visitor", async () => {
      const body = await failure(
        await read(new Headers({ origin: BASE_URL })),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  });

  describe("PUT", () => {
    it("creates the profile with its experience and projects on the first save, answering 201", async () => {
      const { userA, userB } = users;

      const body = await ok(
        await update(userA.headers(), putBody({ expectedVersion: 0 })),
        201,
      );

      expect(body.data.profile).toEqual({
        ...PROFILE_DETAILS_RESPONSE,
        version: 1,
        onboardedAt: null,
      });
      const [row] = await profilesOf(userA.id);
      expect(row).toMatchObject({
        yearsExperience: 4,
        payCurrency: "GBP",
        workModes: ["remote", "hybrid"],
      });
      const experiences = await experiencesOf(userA.id);
      expect(experiences.map((experience) => experience.isCurrent)).toEqual([
        true,
        false,
      ]);
      expect(await projectsOf(userA.id)).toHaveLength(1);
      expect(await profilesOf(userB.id)).toEqual([]);
      const reloaded = await ok(await read(userA.headers()));
      expect(reloaded.data.profile).toEqual(body.data.profile);
    });

    it("marks onboarding complete on the first save from setup and never moves the date", async () => {
      const { userA, userB } = users;
      await seed(userB.id);

      const created = await ok(
        await update(
          userA.headers(),
          putBody({ expectedVersion: 0, completeOnboarding: true }),
        ),
        201,
      );
      const again = await ok(
        await update(
          userB.headers(),
          putBody({ completeOnboarding: true, workModes: ["in-office"] }),
        ),
      );

      expect(created.data.profile.onboardedAt).toBe(NOW.toISOString());
      expect(again.data.profile.onboardedAt).toBe(ONBOARDED_AT.toISOString());
    });

    it("answers 422 for a completeOnboarding value other than true", async () => {
      const { userA } = users;

      await failure(
        await update(
          userA.headers(),
          putBody({ expectedVersion: 0, completeOnboarding: false }),
        ),
        422,
      );
      expect(await profilesOf(userA.id)).toEqual([]);
    });

    it("runs today's daily match right after the save", async () => {
      const { userA } = users;

      await ok(
        await update(userA.headers(), putBody({ expectedVersion: 0 })),
        201,
      );

      const runs = await testDb
        .select()
        .from(matchRuns)
        .where(eq(matchRuns.userId, userA.id));
      expect(runs).toMatchObject([
        { runDate: londonDate(NOW), status: "complete", profileVersion: 1 },
      ]);
    });

    it("replaces the experience and projects and raises the version by 1, keeping the onboarding date", async () => {
      const { userA } = users;
      await seed(userA.id);

      const body = await ok(
        await update(
          userA.headers(),
          putBody({
            experiences: [PROFILE_DETAILS.experiences[1]],
            projects: [],
            workModes: ["in-office"],
          }),
        ),
      );

      expect(body.data.profile).toMatchObject({
        version: STORED_VERSION + 1,
        onboardedAt: ONBOARDED_AT.toISOString(),
        workModes: ["in-office"],
        experience: { totalMonths: 12, totalYears: 1, band: "junior" },
      });
      expect(await experiencesOf(userA.id)).toHaveLength(1);
      expect(await projectsOf(userA.id)).toEqual([]);
      const [row] = await profilesOf(userA.id);
      expect(row).toMatchObject({
        yearsExperience: 1,
        workModes: ["in_office"],
      });
    });

    it("never lets a project change the years or the level", async () => {
      const { userA } = users;
      const longProject = {
        name: "Open source maintainer",
        description: "Ten years of evenings.",
        skills: ["Rust"],
      };

      const body = await ok(
        await update(
          userA.headers(),
          putBody({ expectedVersion: 0, projects: [longProject] }),
        ),
        201,
      );

      expect(body.data.profile).toMatchObject({
        experience: PROFILE_DETAILS_RESPONSE.experience,
      });
    });

    it("keeps the version when nothing changed", async () => {
      const { userA } = users;
      await seed(userA.id);

      const body = await ok(
        await update(
          userA.headers(),
          putBody({ targetRoles: [" Frontend Engineer ", "UI Engineer"] }),
        ),
      );

      expect(body.data.profile.version).toBe(STORED_VERSION);
    });

    it.each([STORED_VERSION - 1, STORED_VERSION + 1, 0])(
      "answers 409 PROFILE_VERSION_CONFLICT and changes nothing for expectedVersion %i",
      async (expectedVersion) => {
        await seed(users.userA.id);
        const before = await storedState(users.userA.id);

        const body = await failure(
          await update(
            users.userA.headers(),
            putBody({ expectedVersion, projects: [] }),
          ),
          409,
        );

        expect(body.error.code).toBe("PROFILE_VERSION_CONFLICT");
        expect(await storedState(users.userA.id)).toEqual(before);
      },
    );

    it("saves the company preferences and returns them on the next read", async () => {
      const preferences = {
        desiredSectors: ["fintech"],
        unwantedSectors: ["consultancy"],
        companyValues: ["learning"],
        companySizes: ["scaleup"],
        needsVisaSponsorship: true,
        employmentTypes: ["permanent"],
      };

      await ok(
        await update(
          users.userA.headers(),
          putBody({ expectedVersion: 0, ...preferences }),
        ),
        201,
      );
      const body = await ok(await read(users.userA.headers()));

      expect(body.data.profile).toMatchObject(preferences);
    });

    it("lets exactly one of two simultaneous saves with the same expectedVersion win", async () => {
      const { userA } = users;
      await seed(userA.id);

      const responses = await Promise.all([
        update(userA.headers(), putBody({ summary: "First writer" })),
        update(userA.headers(), putBody({ summary: "Second writer" })),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      const [row] = await profilesOf(userA.id);
      expect(row.version).toBe(STORED_VERSION + 1);
      expect(await experiencesOf(userA.id)).toHaveLength(2);
    });

    it("never changes another person's profile, and cannot be pointed at it", async () => {
      const { userA, userB } = users;
      await seed(userA.id);
      const before = await storedState(userA.id);

      const stale = await failure(
        await update(userB.headers(), putBody({ summary: "B overwrites A" })),
        409,
      );
      const smuggled = await failure(
        await update(
          userB.headers(),
          putBody({ expectedVersion: 0, userId: userA.id }),
        ),
        422,
      );

      expect(stale.error.code).toBe("PROFILE_VERSION_CONFLICT");
      expect(smuggled.error.code).toBe("INVALID_FIELD");
      expect(await storedState(userA.id)).toEqual(before);
      expect(await profilesOf(userB.id)).toEqual([]);
    });

    const INVALID_BODIES: { problem: string; body: PutBody; field: string }[] =
      [
        {
          problem: "no target role",
          body: putBody({ targetRoles: [] }),
          field: "targetRoles",
        },
        {
          problem: "a town that is not in the gazetteer",
          body: putBody({ homeTownKey: "atlantis" }),
          field: "homeTownKey",
        },
        {
          problem: "a role that ends before it starts",
          body: putBody({
            experiences: [
              {
                ...PROFILE_DETAILS.experiences[1],
                startMonth: "2022-05",
                endMonth: "2022-01",
              },
            ],
          }),
          field: "experiences.0.endMonth",
        },
        {
          problem: "a project with no name",
          body: putBody({
            projects: [{ name: " ", description: "", skills: [] }],
          }),
          field: "projects.0.name",
        },
        {
          problem: "the old years of experience field",
          body: putBody({ yearsExperience: 4 }),
          field: "body",
        },
        {
          problem: "no expectedVersion",
          body: { ...PROFILE_DETAILS },
          field: "expectedVersion",
        },
      ];

    it.each(INVALID_BODIES)(
      "answers 422 INVALID_FIELD naming $field for $problem and changes nothing",
      async ({ body, field }) => {
        await seed(users.userA.id);
        const before = await storedState(users.userA.id);

        const parsed = await failure(
          await update(users.userA.headers(), body),
          422,
        );

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(parsed.error.details?.map((detail) => detail.field)).toContain(
          field,
        );
        expect(await storedState(users.userA.id)).toEqual(before);
      },
    );

    it("accepts a long experience timeline over the old 8 KB limit", async () => {
      const longRole = {
        ...PROFILE_DETAILS.experiences[1],
        description: "d".repeat(MAX_DESCRIPTION_LENGTH),
      };
      const experiences = Array.from({ length: 5 }, () => longRole);
      const body = putBody({ expectedVersion: 0, experiences });
      expect(JSON.stringify(body).length).toBeGreaterThan(OVER_OLD_BODY_LIMIT);

      await ok(await update(users.userA.headers(), body), 201);
    });

    it("answers 413 PAYLOAD_TOO_LARGE for a body over the profile limit", async () => {
      const parsed = await failure(
        await update(
          users.userA.headers(),
          putBody({
            expectedVersion: 0,
            summary: "s".repeat(OVER_PROFILE_BODY_LIMIT),
          }),
        ),
        413,
      );

      expect(parsed.error.code).toBe("PAYLOAD_TOO_LARGE");
      expect(await profilesOf(users.userA.id)).toEqual([]);
    });

    it.each([
      { origin: EVIL_ORIGIN, description: "a different site" },
      { origin: null, description: "no origin header" },
    ])(
      "answers 403 INVALID_ORIGIN for a request from $description",
      async ({ origin }) => {
        const parsed = await failure(
          await update(users.userA.headers(), putBody({ expectedVersion: 0 }), {
            origin,
          }),
          403,
        );

        expect(parsed.error.code).toBe("INVALID_ORIGIN");
        expect(await profilesOf(users.userA.id)).toEqual([]);
      },
    );

    it("answers 401 UNAUTHENTICATED for a signed-out visitor and creates nothing", async () => {
      const body = await failure(
        await update(
          new Headers({ origin: BASE_URL }),
          putBody({ expectedVersion: 0 }),
        ),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  });
});
