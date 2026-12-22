import { describe, expect, it } from "vitest";
import { profileInputSchema } from "@/lib/accounts/profile-input";

const MAX_SUMMARY_LENGTH = 1000;
const MAX_SKILLS = 30;
const MAX_SKILL_LENGTH = 40;
const MAX_YEARS_EXPERIENCE = 50;

function parse(input: Record<string, unknown>) {
  return profileInputSchema.safeParse({
    summary: null,
    skills: [],
    yearsExperience: null,
    ...input,
  });
}

function parsedProfile(input: Record<string, unknown>) {
  const result = parse(input);
  if (!result.success) throw new Error("Expected the profile to be accepted");
  return result.data;
}

describe("profileInputSchema", () => {
  it("trims the summary and accepts a missing or null one", () => {
    expect(parsedProfile({ summary: "  Payments APIs  " }).summary).toBe(
      "Payments APIs",
    );
    expect(parsedProfile({ summary: null }).summary ?? null).toBeNull();
    expect(
      profileInputSchema.safeParse({ skills: [], yearsExperience: 3 }).success,
    ).toBe(true);
  });

  it("limits the summary to 1000 characters", () => {
    expect(parse({ summary: "s".repeat(MAX_SUMMARY_LENGTH) }).success).toBe(
      true,
    );
    expect(parse({ summary: "s".repeat(MAX_SUMMARY_LENGTH + 1) }).success).toBe(
      false,
    );
  });

  it("trims skills, keeps their case and removes duplicates ignoring case, keeping the first spelling", () => {
    const { skills } = parsedProfile({
      skills: ["  TypeScript ", "PostgreSQL", "typescript", "POSTGRESQL", "Go"],
    });

    expect(skills).toEqual(["TypeScript", "PostgreSQL", "Go"]);
  });

  it("rejects blank skills and skills over 40 characters", () => {
    expect(parse({ skills: ["   "] }).success).toBe(false);
    expect(parse({ skills: [""] }).success).toBe(false);
    expect(parse({ skills: ["s".repeat(MAX_SKILL_LENGTH)] }).success).toBe(
      true,
    );
    expect(parse({ skills: ["s".repeat(MAX_SKILL_LENGTH + 1)] }).success).toBe(
      false,
    );
  });

  it("limits skills to 30 items", () => {
    const skills = (count: number) =>
      Array.from({ length: count }, (_, index) => `skill ${index}`);

    expect(parse({ skills: skills(MAX_SKILLS) }).success).toBe(true);
    expect(parse({ skills: skills(MAX_SKILLS + 1) }).success).toBe(false);
  });

  it("accepts whole years of experience from 0 to 50 and null", () => {
    expect(parse({ yearsExperience: 0 }).success).toBe(true);
    expect(parse({ yearsExperience: MAX_YEARS_EXPERIENCE }).success).toBe(true);
    expect(parse({ yearsExperience: null }).success).toBe(true);
    expect(parse({ yearsExperience: -1 }).success).toBe(false);
    expect(parse({ yearsExperience: MAX_YEARS_EXPERIENCE + 1 }).success).toBe(
      false,
    );
    expect(parse({ yearsExperience: 2.5 }).success).toBe(false);
    expect(parse({ yearsExperience: "4" }).success).toBe(false);
  });

  it("rejects unknown keys, such as a user ID or an onboarding date", () => {
    expect(
      parse({ userId: "00000000-0000-4000-8000-000000000001" }).success,
    ).toBe(false);
    expect(parse({ onboardedAt: "2026-12-21T12:00:00.000Z" }).success).toBe(
      false,
    );
  });
});
