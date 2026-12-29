import { describe, expect, it } from "vitest";
import { profileDetailsSchema } from "@/lib/accounts/profile-details-input";

const VALID = {
  summary: null,
  targetRoles: ["Frontend Engineer"],
  minimumPay: { amount: 50000, period: "year" },
  homeTownKey: "reading",
  maxDistanceMiles: 50,
  workModes: ["remote", "hybrid"],
  experiences: [
    {
      title: "Frontend Engineer",
      company: "Ocado Technology",
      description: "Checkout pages in React.",
      startMonth: "2023-03",
      endMonth: null,
      skills: ["React", "TypeScript"],
    },
  ],
  projects: [
    {
      name: "Budget tracker",
      description: "Next.js app.",
      skills: ["Next.js"],
    },
  ],
  extraSkills: ["AWS Cloud Practitioner"],
};

function parse(overrides: Record<string, unknown>) {
  return profileDetailsSchema.safeParse({ ...VALID, ...overrides });
}

function issuePaths(overrides: Record<string, unknown>): string[] {
  const result = parse(overrides);
  if (result.success) return [];
  const paths: string[] = [];
  for (const issue of result.error.issues) paths.push(issue.path.join("."));
  return paths;
}

describe("profileDetailsSchema", () => {
  it("accepts a full profile", () => {
    expect(parse({}).success).toBe(true);
  });

  it("treats a missing relocation answer as not willing and rejects other values", () => {
    const parsed = parse({ willingToRelocate: undefined });
    expect(parsed.success && parsed.data.willingToRelocate).toBe(false);
    expect(issuePaths({ willingToRelocate: "yes" })).toEqual([
      "willingToRelocate",
    ]);
  });

  it("needs one to five target roles and drops repeats ignoring case", () => {
    expect(issuePaths({ targetRoles: [] })).toEqual(["targetRoles"]);
    expect(issuePaths({ targetRoles: ["a", "b", "c", "d", "e", "f"] })).toEqual(
      ["targetRoles"],
    );
    const parsed = parse({
      targetRoles: [" Frontend Engineer ", "frontend engineer"],
    });
    expect(parsed.success && parsed.data.targetRoles).toEqual([
      "Frontend Engineer",
    ]);
  });

  it("accepts no minimum pay and rejects a non-positive amount", () => {
    expect(parse({ minimumPay: null }).success).toBe(true);
    expect(issuePaths({ minimumPay: { amount: 0, period: "year" } })).toEqual([
      "minimumPay.amount",
    ]);
  });

  it("only accepts a home town from the gazetteer", () => {
    expect(parse({ homeTownKey: null }).success).toBe(true);
    expect(issuePaths({ homeTownKey: "atlantis" })).toEqual(["homeTownKey"]);
  });

  it("only accepts the listed distances, or none for any distance", () => {
    expect(parse({ maxDistanceMiles: null }).success).toBe(true);
    expect(issuePaths({ maxDistanceMiles: 30 })).toEqual(["maxDistanceMiles"]);
  });

  it("accepts the three work modes once each", () => {
    const parsed = parse({ workModes: ["in-office", "remote", "remote"] });
    expect(parsed.success && parsed.data.workModes).toEqual([
      "in-office",
      "remote",
    ]);
    expect(issuePaths({ workModes: ["unspecified"] })).toEqual(["workModes.0"]);
  });

  it("links a role that ends before it starts to its end month", () => {
    const [experience] = VALID.experiences;
    expect(
      issuePaths({
        experiences: [
          { ...experience, startMonth: "2024-05", endMonth: "2024-01" },
        ],
      }),
    ).toEqual(["experiences.0.endMonth"]);
  });

  it("rejects a month that is not YYYY-MM and an empty title", () => {
    const [experience] = VALID.experiences;
    expect(
      issuePaths({
        experiences: [{ ...experience, title: " ", startMonth: "2024-13" }],
      }),
    ).toEqual(["experiences.0.title", "experiences.0.startMonth"]);
  });

  it("stores a blank company as none", () => {
    const [experience] = VALID.experiences;
    const parsed = parse({ experiences: [{ ...experience, company: "  " }] });
    expect(parsed.success && parsed.data.experiences[0].company).toBeNull();
  });

  it("rejects a NUL character in any text", () => {
    expect(issuePaths({ extraSkills: ["AWS\u0000"] })).toEqual([
      "extraSkills.0",
    ]);
  });

  it("rejects unknown fields", () => {
    expect(parse({ yearsExperience: 4 }).success).toBe(false);
  });

  it("leaves the company preferences empty when they are not sent", () => {
    const parsed = parse({});
    expect(parsed.success && parsed.data).toMatchObject({
      desiredSectors: [],
      unwantedSectors: [],
      companyValues: [],
      companySizes: [],
      needsVisaSponsorship: false,
      employmentTypes: [],
    });
  });

  it("accepts known sectors, values, sizes and employment types", () => {
    const parsed = parse({
      desiredSectors: ["fintech", "fintech", "healthtech"],
      unwantedSectors: ["consultancy"],
      companyValues: ["learning"],
      companySizes: ["startup", "scaleup"],
      needsVisaSponsorship: true,
      employmentTypes: ["permanent"],
    });

    expect(parsed.success && parsed.data.desiredSectors).toEqual([
      "fintech",
      "healthtech",
    ]);
  });

  it("rejects unknown preference values and the unknown size or type", () => {
    expect(issuePaths({ desiredSectors: ["banking"] })).toEqual([
      "desiredSectors.0",
    ]);
    expect(issuePaths({ companyValues: ["money"] })).toEqual([
      "companyValues.0",
    ]);
    expect(issuePaths({ companySizes: ["unknown"] })).toEqual([
      "companySizes.0",
    ]);
    expect(issuePaths({ employmentTypes: ["unknown"] })).toEqual([
      "employmentTypes.0",
    ]);
  });

  it("allows at most five sectors in each list and five values", () => {
    const six = [
      "fintech",
      "insurtech",
      "healthtech",
      "legaltech",
      "edtech",
      "cybersecurity",
    ];
    expect(issuePaths({ unwantedSectors: six })).toEqual(["unwantedSectors"]);
    expect(
      issuePaths({
        companyValues: [
          "learning",
          "autonomy",
          "innovation",
          "transparency",
          "collaboration",
          "sustainability",
        ],
      }),
    ).toEqual(["companyValues"]);
  });

  it("refuses a sector that is both wanted and avoided", () => {
    expect(
      issuePaths({
        desiredSectors: ["fintech"],
        unwantedSectors: ["fintech"],
      }),
    ).toEqual(["unwantedSectors"]);
  });
});
