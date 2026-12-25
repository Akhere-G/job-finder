import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "../../../db/auth-schema";
import { dailyMatches, matchRuns } from "../../../db/daily-match-schema";
import { jobInsights } from "../../../db/job-insight-schema";
import { jobs } from "../../../db/job-schema";
import {
  profileExperiences,
  profileProjects,
  profiles,
} from "../../../db/profile-schema";
import { accountFactories } from "./account-factories";
import {
  captureDatabaseError,
  CHECK_VIOLATION,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from "./database-error";
import { testFactories } from "./factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";

const MAX_TARGET_ROLES = 5;
const MAX_EXTRA_SKILLS = 30;
const MAX_EXPERIENCES = 20;
const MAX_PROJECTS = 10;
const MAX_INSIGHT_SKILLS = 15;
const MAX_INSIGHT_REQUIREMENTS = 8;
const INPUT_HASH = "b".repeat(64);
const RUN_DATE = "2026-12-25";
const EXTRACTED_AT = new Date("2026-12-25T06:00:00.000Z");

const accounts = accountFactories(testDb);
const catalogue = testFactories(testDb);

function listOf(count: number, prefix: string): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
}

async function createUserId(): Promise<string> {
  const user = await accounts.users.create();
  return user.id;
}

function experience(userId: string, position = 0) {
  return {
    userId,
    title: "Frontend Engineer",
    startMonth: "2022-01-01",
    endMonth: "2024-06-01",
    isCurrent: false,
    position,
  };
}

function project(userId: string, position = 0) {
  return { userId, name: "Portfolio", position };
}

async function createMatchRun(userId: string) {
  const [run] = await testDb
    .insert(matchRuns)
    .values({ userId, runDate: RUN_DATE, profileVersion: 1 })
    .returning();
  if (!run) throw new Error("Expected a match run.");
  return run;
}

async function dailyMatch(userId: string) {
  const job = await catalogue.jobs.create();
  const run = await createMatchRun(userId);
  return {
    userId,
    jobId: job.id,
    matchRunId: run.id,
    matchedOn: RUN_DATE,
    score: 72,
    verdict: "strong_match" as const,
    scoringVersion: "rules-v3",
  };
}

function insight(jobId: string) {
  return {
    jobId,
    inputHash: INPUT_HASH,
    extractor: "rules" as const,
    extractedAt: EXTRACTED_AT,
  };
}

describe("profile-first schema", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  describe("profiles", () => {
    it("starts a profile with no roles, pay, home town or extra skills", async () => {
      const created = await accounts.profiles.create();

      const [stored] = await testDb
        .select()
        .from(profiles)
        .where(eq(profiles.userId, created.userId));

      expect(stored).toMatchObject({
        targetRoles: [],
        minimumPay: null,
        payCurrency: null,
        payPeriod: null,
        homeTownKey: null,
        maxDistanceMiles: null,
        workModes: [],
        extraSkills: [],
      });
    });

    it("accepts five target roles and rejects six", async () => {
      await accounts.profiles.create({
        targetRoles: listOf(MAX_TARGET_ROLES, "role"),
      });

      const error = await captureDatabaseError(
        accounts.profiles.create({
          targetRoles: listOf(MAX_TARGET_ROLES + 1, "role"),
        }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profiles_target_roles_count",
      });
    });

    it("rejects more than 30 extra skills", async () => {
      const error = await captureDatabaseError(
        accounts.profiles.create({
          extraSkills: listOf(MAX_EXTRA_SKILLS + 1, "skill"),
        }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profiles_extra_skills_count",
      });
    });

    it("accepts a complete minimum pay and rejects a partial one", async () => {
      await accounts.profiles.create({
        minimumPay: 55000,
        payCurrency: "GBP",
        payPeriod: "year",
      });

      const error = await captureDatabaseError(
        accounts.profiles.create({ minimumPay: 55000 }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profiles_pay_all_or_none",
      });
    });

    it("rejects an hourly minimum pay", async () => {
      const error = await captureDatabaseError(
        accounts.profiles.create({
          minimumPay: 30,
          payCurrency: "GBP",
          payPeriod: "hour",
        }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profiles_pay_period_allowed",
      });
    });

    it("accepts a listed maximum distance and rejects any other", async () => {
      await accounts.profiles.create({ maxDistanceMiles: 25 });

      const error = await captureDatabaseError(
        accounts.profiles.create({ maxDistanceMiles: 30 }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profiles_max_distance_allowed",
      });
    });

    it("rejects an unspecified work mode", async () => {
      const error = await captureDatabaseError(
        accounts.profiles.create({ workModes: ["remote", "unspecified"] }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profiles_work_modes_wanted",
      });
    });
  });

  describe("profile experiences", () => {
    it("accepts a current role without an end month", async () => {
      const userId = await createUserId();

      await testDb.insert(profileExperiences).values({
        ...experience(userId),
        endMonth: null,
        isCurrent: true,
      });

      const stored = await testDb
        .select()
        .from(profileExperiences)
        .where(eq(profileExperiences.userId, userId));
      expect(stored).toMatchObject([
        { isCurrent: true, endMonth: null, company: null, skills: [] },
      ]);
    });

    it("rejects a role that is current and has an end month", async () => {
      const userId = await createUserId();

      const error = await captureDatabaseError(
        testDb
          .insert(profileExperiences)
          .values({ ...experience(userId), isCurrent: true }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profile_experiences_end_or_current",
      });
    });

    it("rejects an end month before the start month", async () => {
      const userId = await createUserId();

      const error = await captureDatabaseError(
        testDb
          .insert(profileExperiences)
          .values({ ...experience(userId), endMonth: "2021-01-01" }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profile_experiences_end_after_start",
      });
    });

    it("rejects a start date that is not the first of a month", async () => {
      const userId = await createUserId();

      const error = await captureDatabaseError(
        testDb
          .insert(profileExperiences)
          .values({ ...experience(userId), startMonth: "2022-01-15" }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profile_experiences_start_month",
      });
    });

    it("allows 20 entries per user and rejects a 21st position", async () => {
      const userId = await createUserId();

      await testDb
        .insert(profileExperiences)
        .values(experience(userId, MAX_EXPERIENCES - 1));
      const error = await captureDatabaseError(
        testDb
          .insert(profileExperiences)
          .values(experience(userId, MAX_EXPERIENCES)),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profile_experiences_position_range",
      });
    });

    it("rejects two entries in the same position", async () => {
      const userId = await createUserId();
      await testDb.insert(profileExperiences).values(experience(userId));

      const error = await captureDatabaseError(
        testDb.insert(profileExperiences).values(experience(userId)),
      );

      expect(error).toMatchObject({ code: UNIQUE_VIOLATION });
    });
  });

  describe("profile projects", () => {
    it("rejects an 11th position and an empty name", async () => {
      const userId = await createUserId();

      const positionError = await captureDatabaseError(
        testDb.insert(profileProjects).values(project(userId, MAX_PROJECTS)),
      );
      const nameError = await captureDatabaseError(
        testDb.insert(profileProjects).values({ ...project(userId), name: "" }),
      );

      expect(positionError).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profile_projects_position_range",
      });
      expect(nameError).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "profile_projects_name_length",
      });
    });
  });

  describe("match runs and daily matches", () => {
    it("allows one match run per user and day", async () => {
      const userId = await createUserId();
      await createMatchRun(userId);

      const error = await captureDatabaseError(
        testDb
          .insert(matchRuns)
          .values({ userId, runDate: RUN_DATE, profileVersion: 1 }),
      );

      expect(error).toMatchObject({
        code: UNIQUE_VIOLATION,
        constraint: "match_runs_user_id_run_date_unique",
      });
    });

    it("stores a match with empty badge and reason lists", async () => {
      const userId = await createUserId();
      const [stored] = await testDb
        .insert(dailyMatches)
        .values(await dailyMatch(userId))
        .returning();

      expect(stored).toMatchObject({ badges: [], reasons: [] });
    });

    it("matches a job to a user only once", async () => {
      const userId = await createUserId();
      const first = await dailyMatch(userId);
      await testDb.insert(dailyMatches).values(first);
      const [laterRun] = await testDb
        .insert(matchRuns)
        .values({ userId, runDate: "2026-12-26", profileVersion: 1 })
        .returning();
      if (!laterRun) throw new Error("Expected a match run.");

      const error = await captureDatabaseError(
        testDb.insert(dailyMatches).values({
          ...first,
          matchRunId: laterRun.id,
          matchedOn: "2026-12-26",
        }),
      );

      expect(error).toMatchObject({
        code: UNIQUE_VIOLATION,
        constraint: "daily_matches_user_id_job_id_unique",
      });
    });

    it("rejects badges that are not a list", async () => {
      const userId = await createUserId();

      const error = await captureDatabaseError(
        testDb
          .insert(dailyMatches)
          .values({ ...(await dailyMatch(userId)), badges: { tone: "sage" } }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: "daily_matches_badges_array",
      });
    });

    it("keeps a matched job from being deleted", async () => {
      const userId = await createUserId();
      const match = await dailyMatch(userId);
      await testDb.insert(dailyMatches).values(match);

      const error = await captureDatabaseError(
        testDb.delete(jobs).where(eq(jobs.id, match.jobId)),
      );

      expect(error).toMatchObject({ code: FOREIGN_KEY_VIOLATION });
    });

    it("deletes a run's matches with the run", async () => {
      const userId = await createUserId();
      const match = await dailyMatch(userId);
      await testDb.insert(dailyMatches).values(match);

      await testDb.delete(matchRuns).where(eq(matchRuns.id, match.matchRunId));

      expect(await testDb.select().from(dailyMatches)).toEqual([]);
    });
  });

  describe("cascades from users", () => {
    it("deletes every user-owned row with the user", async () => {
      const created = await accounts.profiles.create();
      const userId = created.userId;
      await testDb.insert(profileExperiences).values(experience(userId));
      await testDb.insert(profileProjects).values(project(userId));
      await testDb.insert(dailyMatches).values(await dailyMatch(userId));

      await testDb.delete(users).where(eq(users.id, userId));

      expect(await testDb.select().from(profiles)).toEqual([]);
      expect(await testDb.select().from(profileExperiences)).toEqual([]);
      expect(await testDb.select().from(profileProjects)).toEqual([]);
      expect(await testDb.select().from(matchRuns)).toEqual([]);
      expect(await testDb.select().from(dailyMatches)).toEqual([]);
    });
  });

  describe("job insights", () => {
    it("stores empty lists by default and is deleted with its job", async () => {
      const job = await catalogue.jobs.create();
      await testDb.insert(jobInsights).values(insight(job.id));

      const [stored] = await testDb.select().from(jobInsights);
      expect(stored).toMatchObject({
        requiredSkills: [],
        niceToHaveSkills: [],
        requirements: [],
        minYearsRequired: null,
        seniorityHint: null,
      });

      await testDb.delete(jobs).where(eq(jobs.id, job.id));
      expect(await testDb.select().from(jobInsights)).toEqual([]);
    });

    it.each([
      [
        "requiredSkills",
        MAX_INSIGHT_SKILLS,
        "job_insights_required_skills_count",
      ],
      [
        "niceToHaveSkills",
        MAX_INSIGHT_SKILLS,
        "job_insights_nice_to_have_skills_count",
      ],
      [
        "requirements",
        MAX_INSIGHT_REQUIREMENTS,
        "job_insights_requirements_count",
      ],
    ] as const)("rejects too many %s", async (field, limit, constraint) => {
      const job = await catalogue.jobs.create();

      const error = await captureDatabaseError(
        testDb
          .insert(jobInsights)
          .values({ ...insight(job.id), [field]: listOf(limit + 1, field) }),
      );

      expect(error).toMatchObject({ code: CHECK_VIOLATION, constraint });
    });
  });

  describe("jobs", () => {
    it("starts a job with no gazetteer location keys", async () => {
      const job = await catalogue.jobs.create();

      const [stored] = await testDb
        .select({ jobLocationKeys: jobs.jobLocationKeys })
        .from(jobs)
        .where(eq(jobs.id, job.id));

      expect(stored).toEqual({ jobLocationKeys: [] });
    });
  });
});
