import { describe, expect, it } from "vitest";
import {
  normaliseCvSuggestion,
  type CvExtractionInput,
} from "@/lib/domain/normalise-cv-suggestion";
import { UK_LOCATION_KEYS } from "@/lib/domain/uk-locations";
import { searchCriteriaSchema } from "@/lib/search/criteria";

const EMPTY: CvExtractionInput = {
  roles: [],
  skills: [],
  locationHint: null,
  workModeHint: null,
};

function extraction(overrides: Partial<CvExtractionInput>): CvExtractionInput {
  return { ...EMPTY, ...overrides };
}

function role(title: string, yearsExperience: number | null = null) {
  return { title, yearsExperience };
}

describe("normaliseCvSuggestion", () => {
  it("trims values, drops empty ones and removes duplicates ignoring case", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({
        roles: [
          role("  Backend Engineer "),
          role("backend engineer"),
          role(" "),
        ],
        skills: [" TypeScript", "typescript", "", "PostgreSQL"],
      }),
    );

    expect(suggestion.roles).toEqual([{ title: "Backend Engineer" }]);
    expect(suggestion.skills).toEqual(["TypeScript", "PostgreSQL"]);
  });

  it.each([
    [-3, 0],
    [7.6, 8],
    [99, 50],
    [4, 4],
  ])("rounds and clamps %d years to %d", (years, expected) => {
    const suggestion = normaliseCvSuggestion(
      extraction({ roles: [role("Data Engineer", years)] }),
    );

    expect(suggestion.roles).toEqual([
      { title: "Data Engineer", yearsExperience: expected },
    ]);
  });

  it("leaves years out when the model gave none", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({ roles: [role("Data Engineer", null)] }),
    );

    expect(suggestion.roles[0]).not.toHaveProperty("yearsExperience");
  });

  it("cuts the lists to the criteria limits and drops values that are too long", () => {
    const roles = Array.from({ length: 10 }, (_, index) =>
      role(`Engineer ${index}`),
    );
    const skills = Array.from({ length: 30 }, (_, index) => `Skill ${index}`);

    const suggestion = normaliseCvSuggestion(
      extraction({
        roles: [role("R".repeat(61)), ...roles],
        skills: ["S".repeat(41), ...skills],
      }),
    );

    expect(suggestion.roles).toHaveLength(5);
    expect(suggestion.roles[0]).toEqual({ title: "Engineer 0" });
    expect(suggestion.skills).toHaveLength(15);
    expect(suggestion.skills[0]).toBe("Skill 0");
  });

  it("drops links, email addresses and NUL characters planted by the CV", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({
        roles: [
          role("Visit https://attacker.example"),
          role("Data\u0000 Engineer"),
        ],
        skills: ["attacker.example/payload", "me@attacker.example", "Go"],
      }),
    );

    expect(suggestion.roles).toEqual([{ title: "Data Engineer" }]);
    expect(suggestion.skills).toEqual(["Go"]);
  });

  it("drops placeholder values a model writes instead of leaving a field empty", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({
        roles: [
          { title: "Data Engineer", yearsExperience: 3 },
          { title: "null", yearsExperience: null },
          { title: "N/A", yearsExperience: null },
        ],
        skills: ["None", "SQL", "undefined"],
      }),
    );

    expect(suggestion.roles).toEqual([
      { title: "Data Engineer", yearsExperience: 3 },
    ]);
    expect(suggestion.skills).toEqual(["SQL"]);
  });

  it("keeps dotted technology names that look like links", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({ skills: ["Node.js/Express", "ASP.NET", "Next.js"] }),
    );

    expect(suggestion.skills).toEqual([
      "Node.js/Express",
      "ASP.NET",
      "Next.js",
    ]);
  });

  it.each<[string, string]>([
    ["London", "london"],
    ["Based in Manchester, UK", "manchester"],
    ["Scotland", "scotland"],
    ["United Kingdom", "uk"],
  ])("maps the location hint %j to %j", (hint, key) => {
    const suggestion = normaliseCvSuggestion(
      extraction({ locationHint: hint }),
    );

    expect(suggestion.location).toBe(key);
  });

  it.each(["Paris", "London or Leeds", "Atlantis", ""])(
    "drops the location hint %j",
    (hint) => {
      const suggestion = normaliseCvSuggestion(
        extraction({ locationHint: hint }),
      );

      expect(suggestion).not.toHaveProperty("location");
    },
  );

  it("keeps a work mode hint and leaves it out when there is none", () => {
    expect(
      normaliseCvSuggestion(extraction({ workModeHint: "hybrid" })).workMode,
    ).toBe("hybrid");
    expect(normaliseCvSuggestion(EMPTY)).not.toHaveProperty("workMode");
  });

  it("always produces roles and skills that pass the search criteria rules", () => {
    const noisy = [
      "",
      " ",
      "x".repeat(200),
      "Ünïcode Ingénieur",
      "Tab\tSeparated",
      "Line\nBreak",
      "\u0000",
      "C++",
      "Node.js",
    ];
    for (let seed = 0; seed < 50; seed++) {
      const pick = (offset: number) =>
        noisy[(seed * 7 + offset) % noisy.length];
      const suggestion = normaliseCvSuggestion(
        extraction({
          roles: Array.from({ length: 8 }, (_, index) =>
            role(pick(index), seed - 20 + index * 3.3),
          ),
          skills: Array.from({ length: 20 }, (_, index) => pick(index + 3)),
        }),
      );
      if (suggestion.roles.length === 0) continue;

      const criteria = searchCriteriaSchema.safeParse({
        roles: suggestion.roles.map(({ title }) => ({ title })),
        location: suggestion.location ?? UK_LOCATION_KEYS[0],
        workMode: suggestion.workMode ?? "unspecified",
        skills: suggestion.skills,
      });
      expect(criteria.success).toBe(true);
      for (const { yearsExperience } of suggestion.roles) {
        if (yearsExperience === undefined) continue;
        expect(Number.isInteger(yearsExperience)).toBe(true);
        expect(yearsExperience).toBeGreaterThanOrEqual(0);
        expect(yearsExperience).toBeLessThanOrEqual(50);
      }
    }
  });
});

function experience(
  overrides: Partial<NonNullable<CvExtractionInput["experiences"]>[number]>,
) {
  return {
    title: "Frontend Engineer",
    company: "Ocado Technology",
    startMonth: "2023-03",
    endMonth: null,
    isCurrent: true,
    description: "Built the checkout pages.",
    skills: ["React", "TypeScript"],
    ...overrides,
  };
}

describe("normaliseCvSuggestion experience and projects", () => {
  it("keeps dated experiences with their skills and projects", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({
        experiences: [
          experience({}),
          experience({
            title: "Junior Web Developer",
            company: null,
            startMonth: "2021-01",
            endMonth: "2023-02",
            isCurrent: false,
            description: null,
            skills: ["JavaScript", "javascript"],
          }),
        ],
        projects: [
          {
            name: " Budget tracker ",
            description: "A Next.js app.",
            skills: ["Next.js", "PostgreSQL"],
          },
        ],
      }),
    );

    expect(suggestion.experiences).toEqual([
      {
        title: "Frontend Engineer",
        company: "Ocado Technology",
        startMonth: "2023-03",
        endMonth: null,
        current: true,
        description: "Built the checkout pages.",
        skills: ["React", "TypeScript"],
      },
      {
        title: "Junior Web Developer",
        company: null,
        startMonth: "2021-01",
        endMonth: "2023-02",
        current: false,
        description: "",
        skills: ["JavaScript"],
      },
    ]);
    expect(suggestion.projects).toEqual([
      {
        name: "Budget tracker",
        description: "A Next.js app.",
        skills: ["Next.js", "PostgreSQL"],
      },
    ]);
  });

  it("drops months that are not real months or that end before they start", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({
        experiences: [
          experience({ startMonth: "2023-13", endMonth: "March 2024" }),
          experience({
            title: "Analyst",
            startMonth: "2022-05",
            endMonth: "2021-01",
            isCurrent: false,
          }),
        ],
      }),
    );

    expect(suggestion.experiences[0]).toMatchObject({
      startMonth: null,
      endMonth: null,
    });
    expect(suggestion.experiences[1]).toMatchObject({
      startMonth: "2022-05",
      endMonth: null,
      current: false,
    });
  });

  it("drops entries without a title or name and contact details in descriptions", () => {
    const suggestion = normaliseCvSuggestion(
      extraction({
        experiences: [
          experience({ title: " " }),
          experience({ description: "Email me at alex@example.com" }),
        ],
        projects: [{ name: "none", description: "", skills: [] }],
      }),
    );

    expect(suggestion.experiences).toHaveLength(1);
    expect(suggestion.experiences[0].description).toBe("");
    expect(suggestion.projects).toEqual([]);
  });

  it("gives empty lists when the model sent no experience or projects", () => {
    const suggestion = normaliseCvSuggestion(extraction({}));

    expect(suggestion.experiences).toEqual([]);
    expect(suggestion.projects).toEqual([]);
  });
});
