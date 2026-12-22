import { describe, expect, it } from "vitest";
import { profileInputSchema } from "@/lib/accounts/profile-input";

const NUL = "\u0000";

function parse(input: Record<string, unknown>) {
  return profileInputSchema.safeParse({
    summary: null,
    skills: [],
    yearsExperience: null,
    ...input,
  });
}

function failedFields(input: Record<string, unknown>): string[] {
  const result = parse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.path.join("."));
}

describe("profileInputSchema NUL characters", () => {
  it.each([
    { where: "the start", summary: `${NUL}Backend engineer` },
    { where: "the middle", summary: `Backend${NUL}engineer` },
    { where: "the end", summary: `Backend engineer${NUL}` },
  ])("rejects a summary with a NUL character at $where", ({ summary }) => {
    expect(parse({ summary }).success).toBe(false);
    expect(failedFields({ summary })).toEqual(["summary"]);
  });

  it("rejects a summary that is only a NUL character", () => {
    expect(parse({ summary: NUL }).success).toBe(false);
  });

  it.each([
    { where: "the start", skill: `${NUL}TypeScript` },
    { where: "the middle", skill: `Type${NUL}Script` },
    { where: "the end", skill: `TypeScript${NUL}` },
  ])("rejects a skill with a NUL character at $where", ({ skill }) => {
    expect(parse({ skills: ["Go", skill] }).success).toBe(false);
    expect(failedFields({ skills: ["Go", skill] })).toEqual(["skills.1"]);
  });

  it("still accepts ordinary punctuation and non-ASCII text", () => {
    expect(
      parse({
        summary: "Développeur C++ / .NET – 5 ans",
        skills: ["C#", "Ünï"],
      }).success,
    ).toBe(true);
  });
});
