import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "../../../db/auth-schema";
import { profiles } from "../../../db/profile-schema";
import { accountFactories } from "./account-factories";
import {
  captureDatabaseError,
  CHECK_VIOLATION,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from "./database-error";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";

const PROFILE_USER_FOREIGN_KEY = "profiles_user_id_users_id_fkey";
const MISSING_USER_ID = "00000000-0000-0000-0000-000000000000";
const MAX_SUMMARY_LENGTH = 1000;
const MAX_SKILLS = 30;
const MAX_YEARS_EXPERIENCE = 50;

const factory = accountFactories(testDb);

async function findProfile(userId: string) {
  const [profile] = await testDb
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return profile;
}

function skillList(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `skill-${index}`);
}

describe("profiles constraints", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  describe("defaults", () => {
    it("starts a profile at version 1 in the London time zone with nothing filled in", async () => {
      const created = await factory.profiles.create();

      expect(await findProfile(created.userId)).toMatchObject({
        version: 1,
        timezone: "Europe/London",
        summary: null,
        skills: [],
        yearsExperience: null,
        onboardedAt: null,
      });
    });
  });

  describe("user", () => {
    it("rejects a profile for a user that does not exist", async () => {
      const error = await captureDatabaseError(
        factory.profiles.create({ userId: MISSING_USER_ID }),
      );

      expect(error).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: PROFILE_USER_FOREIGN_KEY,
      });
    });

    it("rejects a second profile for the same user", async () => {
      const created = await factory.profiles.create();

      const error = await captureDatabaseError(
        factory.profiles.create({ userId: created.userId }),
      );

      expect(error).toMatchObject({ code: UNIQUE_VIOLATION });
    });

    it("deletes the profile when the user is deleted", async () => {
      const created = await factory.profiles.create();

      await testDb.delete(users).where(eq(users.id, created.userId));

      expect(await findProfile(created.userId)).toBeUndefined();
    });
  });

  describe("summary", () => {
    it("accepts a summary of exactly 1,000 characters", async () => {
      const summary = "a".repeat(MAX_SUMMARY_LENGTH);

      const created = await factory.profiles.create({ summary });

      expect(await findProfile(created.userId)).toMatchObject({ summary });
    });

    it("rejects a summary longer than 1,000 characters", async () => {
      const error = await captureDatabaseError(
        factory.profiles.create({
          summary: "a".repeat(MAX_SUMMARY_LENGTH + 1),
        }),
      );

      expect(error).toMatchObject({ code: CHECK_VIOLATION });
    });
  });

  describe("skills", () => {
    it("accepts exactly 30 skills", async () => {
      const skills = skillList(MAX_SKILLS);

      const created = await factory.profiles.create({ skills });

      expect(await findProfile(created.userId)).toMatchObject({ skills });
    });

    it("rejects more than 30 skills", async () => {
      const error = await captureDatabaseError(
        factory.profiles.create({ skills: skillList(MAX_SKILLS + 1) }),
      );

      expect(error).toMatchObject({ code: CHECK_VIOLATION });
    });
  });

  describe("years of experience", () => {
    it.each([0, MAX_YEARS_EXPERIENCE])("accepts %i years", async (years) => {
      const created = await factory.profiles.create({ yearsExperience: years });

      expect(await findProfile(created.userId)).toMatchObject({
        yearsExperience: years,
      });
    });

    it.each([-1, MAX_YEARS_EXPERIENCE + 1])(
      "rejects %i years",
      async (years) => {
        const error = await captureDatabaseError(
          factory.profiles.create({ yearsExperience: years }),
        );

        expect(error).toMatchObject({ code: CHECK_VIOLATION });
      },
    );
  });
});
