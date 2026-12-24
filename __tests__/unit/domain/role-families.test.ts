import { describe, expect, it } from "vitest";
import {
  familiesForTitle,
  matchRoleTitle,
  ROLE_FAMILIES,
  titleSearchTerms,
  type RoleFamilyId,
} from "@/lib/domain/role-families";

const CATALOGUE_TITLES: Record<RoleFamilyId, readonly string[]> = {
  backend: [
    "Senior Backend Engineer",
    "Senior Backend Software Engineer - Infrastructure",
    "Senior Software Engineer (Backend)- Merchants",
  ],
  frontend: ["Web Developer", "Senior Web Engineer", "Frontend Engineer"],
  full_stack: [
    "Software Engineer II (Full-Stack) - Growth",
    "Senior Software Engineer (Full Stack) - EMEA Pricing and Affordability",
  ],
  mobile: [
    "Software Engineer II - Android",
    "Staff Mobile Engineer (Engineer, Mobile - 5)",
    "Senior iOS Engineer",
  ],
  data_engineering: [
    "Data Engineer",
    "Data Engineer, Security Analytics",
    "Lead Engineer, Data Platform",
  ],
  data_science: [
    "Staff Data Scientist",
    "Data Scientist - Audiobooks Analytics",
    "Data Scientist - Music Mission",
  ],
  ml_ai: [
    "Senior Machine Learning Engineer, Vision Models",
    "Lead Machine Learning Scientist, Business Banking",
    "Tech Lead Manager - ML Autonomy Performance",
  ],
  platform: [
    "Staff DevOps Engineer",
    "Staff SRE, Incident Management",
    "Forward Deployed Site Reliability Engineer - US Government",
    "Senior Network Engineer",
  ],
  security: [
    "Security Engineer -  Enterprise Security",
    "Information Security Engineer - Insider Risk",
    "Senior Identity Security Engineer",
  ],
  qa: ["QA Engineer", "Senior Test Engineer", "Test Automation Engineer"],
  product: [
    "Product Manager - Cloud",
    "Principal Product Manager - Audio and Media Playback",
    "Senior Technical Product Manager",
  ],
  design: [
    "Product Designer - US Government",
    "Visual Designer",
    "Senior Design Researcher - User Science",
  ],
  it_support: [
    "Cloud Support Engineer (London UK office)",
    "Linux Desktop Support Engineer (London UK office)",
    "Associate Linux Support Engineer",
  ],
};

const SENIORITY_WORDS = /\b(senior|junior|lead|principal|staff|intern)\b/i;
const MIN_SYNONYMS = 3;

describe("ROLE_FAMILIES", () => {
  it("lists the thirteen families from the ticket", () => {
    const ids = ROLE_FAMILIES.map((family) => family.id);

    expect(ids).toEqual([
      "backend",
      "frontend",
      "full_stack",
      "mobile",
      "data_engineering",
      "data_science",
      "ml_ai",
      "platform",
      "security",
      "qa",
      "product",
      "design",
      "it_support",
    ]);
  });

  it.each(ROLE_FAMILIES.map((family) => [family.id, family] as const))(
    "gives %s enough synonyms and none with a seniority word",
    (_id, family) => {
      expect(family.synonyms.length).toBeGreaterThanOrEqual(MIN_SYNONYMS);
      for (const synonym of family.synonyms) {
        expect(synonym).not.toMatch(SENIORITY_WORDS);
      }
    },
  );
});

describe("familiesForTitle", () => {
  const cases: [RoleFamilyId, string][] = [];
  for (const [family, titles] of Object.entries(CATALOGUE_TITLES)) {
    for (const title of titles) cases.push([family as RoleFamilyId, title]);
  }

  it.each(cases)("puts a real %s title in its family: %s", (family, title) => {
    expect(familiesForTitle(title)).toContain(family);
  });

  it("keeps a full-stack title out of the backend and frontend families", () => {
    expect(familiesForTitle("Full Stack Engineer")).toEqual(["full_stack"]);
  });

  it("puts a title that names two specialisms in both families", () => {
    const families = familiesForTitle("ML Platform Engineer");

    expect(families).toContain("ml_ai");
    expect(families).toContain("platform");
  });

  it("finds no family for a title outside tech", () => {
    expect(familiesForTitle("Senior Treasury Analyst")).toEqual([]);
    expect(familiesForTitle("Sales Development Representative")).toEqual([]);
  });
});

describe("matchRoleTitle", () => {
  it("matches a related title through its family", () => {
    expect(matchRoleTitle("Software Engineer", "Backend Developer")).toEqual({
      kind: "family",
      family: expect.objectContaining({ id: "backend", label: "Backend" }),
    });
  });

  it("prefers an exact phrase match to a family match", () => {
    expect(
      matchRoleTitle("Software Engineer", "Senior Software Engineer, Payments"),
    ).toEqual({ kind: "exact" });
  });

  it("ignores seniority words when matching through a family", () => {
    expect(
      matchRoleTitle("Senior Data Engineer", "Data Platform Engineer"),
    ).toEqual({
      kind: "family",
      family: expect.objectContaining({ id: "data_engineering" }),
    });
  });

  it("does not treat product management and product design as related", () => {
    expect(matchRoleTitle("Product Manager", "Product Designer")).toEqual({
      kind: "none",
    });
  });

  it("does not widen a generic engineering search to mobile, data or QA roles", () => {
    expect(matchRoleTitle("Software Engineer", "iOS Developer")).toEqual({
      kind: "none",
    });
    expect(matchRoleTitle("Software Engineer", "Data Scientist")).toEqual({
      kind: "none",
    });
    expect(matchRoleTitle("Software Engineer", "QA Analyst")).toEqual({
      kind: "none",
    });
  });

  it("falls back to exact matching for a title in no family", () => {
    expect(matchRoleTitle("Underwater Basket Weaver", "Basket Weaver")).toEqual(
      { kind: "none" },
    );
    expect(matchRoleTitle("Basket Weaver", "Senior Basket Weaver")).toEqual({
      kind: "exact",
    });
  });
});

describe("titleSearchTerms", () => {
  it("adds the synonyms of the roles' families without duplicates", () => {
    const terms = titleSearchTerms(["Software Engineer", "software engineer"]);

    expect(terms).toContain("software engineer");
    expect(terms).toContain("backend");
    expect(terms).toContain("frontend");
    expect(new Set(terms).size).toBe(terms.length);
  });

  it("keeps a role in no family as the only term", () => {
    expect(titleSearchTerms(["Basket Weaver"])).toEqual(["basket weaver"]);
  });
});
