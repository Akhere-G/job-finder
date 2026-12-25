import { describe, expect, it } from "vitest";
import { RULES_V2_WEIGHTS } from "@/lib/config/parse-config";
import {
  skillCoverage,
  splitRequirements,
} from "@/lib/domain/scoring/skill-coverage";

const LEVER_STYLE = [
  "We build payment rails for Europe.",
  "What you'll bring",
  "Strong TypeScript and PostgreSQL.",
  "Benefits",
  "Private health care and a Kafka book club.",
].join("\n");

describe("splitRequirements", () => {
  it("returns only the section between the requirements and benefits headings", () => {
    const { requirements, rest } = splitRequirements(LEVER_STYLE);

    expect(requirements).toBe("Strong TypeScript and PostgreSQL.");
    expect(rest).toContain("payment rails");
    expect(rest).toContain("Kafka book club");
    expect(rest).not.toContain("Strong TypeScript");
  });

  it("treats the whole text as the rest when there is no requirements heading", () => {
    expect(splitRequirements("Build services in Go.")).toEqual({
      requirements: "",
      rest: "Build services in Go.",
    });
  });
});

describe("skillCoverage", () => {
  it("counts each skill once at its best place and names the required ones", () => {
    const description = [
      "Requirements",
      "TypeScript experience.",
      "About us",
      "We like Kafka.",
    ].join("\n");

    expect(
      skillCoverage(
        ["TypeScript", "Kafka"],
        { title: "Backend Engineer", description },
        RULES_V2_WEIGHTS,
      ),
    ).toMatchObject({
      points:
        RULES_V2_WEIGHTS.skillInRequirements +
        RULES_V2_WEIGHTS.skillInDescription,
      reason: "Asks for TypeScript",
      confirms: "skills",
    });
  });

  it("scores a skill in the title highest and caps the total", () => {
    const skills = ["Go", "Rust", "Python", "Java"];
    const coverage = skillCoverage(
      skills,
      { title: "Go Rust Python Java Engineer", description: null },
      RULES_V2_WEIGHTS,
    );

    expect(coverage?.points).toBe(RULES_V2_WEIGHTS.maxSkills);
  });

  it("says the description mentions a skill found only outside the requirements", () => {
    expect(
      skillCoverage(
        ["Kafka"],
        { title: "Backend Engineer", description: "We use Kafka." },
        RULES_V2_WEIGHTS,
      )?.reason,
    ).toBe("Description mentions Kafka");
  });

  it("gives nothing when no requested skill appears", () => {
    expect(
      skillCoverage(
        ["Elixir"],
        { title: "Backend Engineer", description: "We use Go." },
        RULES_V2_WEIGHTS,
      ),
    ).toBe(undefined);
  });
});
