import { describe, expect, it } from "vitest";
import {
  cvLabelSetSchema,
  scoreCvSuggestion,
  summariseCvScores,
} from "@/lib/evaluation/score-cv-suggestion";

const LABEL = {
  file: "backend.pdf",
  expectedRoles: ["Backend Engineer", "Software Engineer"],
  expectedSkills: ["TypeScript", "PostgreSQL", "AWS", "Docker"],
  irrelevantTerms: ["Barista"],
};

describe("scoreCvSuggestion", () => {
  it("counts a suggestion as useful when half the expected roles and skills appear, ignoring case", () => {
    const score = scoreCvSuggestion(
      {
        roles: [{ title: "Senior backend engineer", yearsExperience: 4 }],
        skills: ["typescript", "aws", "Kubernetes"],
      },
      LABEL,
    );

    expect(score).toEqual({
      roleRecall: 0.5,
      skillRecall: 0.5,
      irrelevantInTopThree: false,
      useful: true,
    });
  });

  it("is not useful when too few expected skills appear", () => {
    const score = scoreCvSuggestion(
      { roles: [{ title: "Backend Engineer" }], skills: ["AWS"] },
      LABEL,
    );

    expect(score.useful).toBe(false);
  });

  it("is not useful when an irrelevant term is in the top three roles or skills", () => {
    const score = scoreCvSuggestion(
      {
        roles: [{ title: "Barista" }, { title: "Backend Engineer" }],
        skills: ["TypeScript", "PostgreSQL"],
      },
      LABEL,
    );

    expect(score.irrelevantInTopThree).toBe(true);
    expect(score.useful).toBe(false);
  });

  it("treats an empty expected list as met", () => {
    const score = scoreCvSuggestion(
      { roles: [], skills: [] },
      {
        file: "no-tech.pdf",
        expectedRoles: [],
        expectedSkills: [],
        irrelevantTerms: [],
      },
    );

    expect(score.useful).toBe(true);
  });
});

describe("summariseCvScores", () => {
  it("reports the useful share and whether it meets the 80% bar", () => {
    const useful = {
      roleRecall: 1,
      skillRecall: 1,
      irrelevantInTopThree: false,
      useful: true,
    };
    const missed = { ...useful, useful: false };

    expect(summariseCvScores([useful, useful, useful, useful, missed])).toEqual(
      {
        usefulShare: 0.8,
        meetsBar: true,
      },
    );
    expect(summariseCvScores([useful, missed]).meetsBar).toBe(false);
  });
});

describe("cvLabelSetSchema", () => {
  it("accepts a list of labelled CVs and refuses unknown keys", () => {
    expect(cvLabelSetSchema.safeParse([LABEL]).success).toBe(true);
    expect(cvLabelSetSchema.safeParse([{ ...LABEL, extra: 1 }]).success).toBe(
      false,
    );
  });
});
