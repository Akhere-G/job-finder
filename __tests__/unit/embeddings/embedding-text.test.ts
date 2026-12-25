import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { NormalisedJob } from "@/lib/ats/job-schema";
import { canonicaliseCriteria } from "@/lib/domain/canonicalise-criteria";
import {
  buildJobEmbeddingText,
  buildProfileEmbeddingText,
  buildSearchEmbeddingText,
  hashEmbeddingText,
  MAX_JOB_DESCRIPTION_CHARACTERS,
} from "@/lib/embeddings/embedding-text";

const MAX_SAFE_DESCRIPTION_CHARACTERS = 12_000;
const EXCESS_DESCRIPTION_CHARACTERS = 5000;
const TEXT_OVERHEAD_ALLOWANCE = 1000;
const NO_KNOWN_NAMES = { knownNames: [] };

function buildJob(overrides: Partial<NormalisedJob> = {}): NormalisedJob {
  return {
    externalSource: "greenhouse",
    externalId: "123",
    title: "Backend Engineer",
    seniority: "unknown",
    locationText: "London, UK",
    locationScope: "uk",
    locationPlaces: ["london"],
    locationHints: [],
    workMode: "hybrid",
    salaryMin: 55000,
    salaryMax: 65000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    description: "Build services with TypeScript and PostgreSQL.",
    applyUrl: "https://job-boards.greenhouse.io/example/jobs/123",
    postedAt: null,
    ...overrides,
  };
}

function jobHash(job: NormalisedJob): string {
  return hashEmbeddingText(buildJobEmbeddingText(job));
}

describe("hashEmbeddingText", () => {
  it("is the SHA-256 hex digest of the exact text", () => {
    const text = "Backend Engineer\nLondon, UK";

    expect(hashEmbeddingText(text)).toBe(
      createHash("sha256").update(text).digest("hex"),
    );
  });
});

describe("job embedding text", () => {
  it("gives the same text and hash for the same job", () => {
    const first = buildJobEmbeddingText(buildJob());
    const second = buildJobEmbeddingText(buildJob());

    expect(second).toBe(first);
    expect(hashEmbeddingText(second)).toBe(hashEmbeddingText(first));
  });

  it("contains the title, location and description", () => {
    const text = buildJobEmbeddingText(
      buildJob({
        title: "Platform Engineer",
        locationText: "Leeds, UK",
        description: "Run Kubernetes clusters.",
      }),
    );

    expect(text).toContain("Platform Engineer");
    expect(text).toContain("Leeds, UK");
    expect(text).toContain("Run Kubernetes clusters.");
  });

  it("keeps the hash when only salary, work mode or apply URL change", () => {
    const original = jobHash(buildJob());

    const changed = buildJob({
      salaryMin: 70000,
      salaryMax: 90000,
      salaryCurrency: "EUR",
      salaryPeriod: "day",
      workMode: "remote",
      applyUrl: "https://job-boards.greenhouse.io/example/jobs/999",
    });

    expect(jobHash(changed)).toBe(original);
  });

  it("keeps the text when only the location hints change", () => {
    const withHints = buildJob({ locationHints: ["United Kingdom", "GB"] });

    expect(buildJobEmbeddingText(withHints)).toBe(
      buildJobEmbeddingText(buildJob()),
    );
  });

  it("keeps the hash when a salary is added to a job without one", () => {
    const withoutSalary = buildJob({
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryPeriod: null,
    });

    expect(jobHash(buildJob())).toBe(jobHash(withoutSalary));
  });

  it.each([
    ["title", { title: "Senior Backend Engineer" }],
    ["location", { locationText: "Manchester, UK" }],
    ["description", { description: "Build services with Go." }],
  ])("changes the hash when the %s changes", (_field, change) => {
    expect(jobHash(buildJob(change))).not.toBe(jobHash(buildJob()));
  });

  it("builds text without placeholder words for a missing location or description", () => {
    const text = buildJobEmbeddingText(
      buildJob({ locationText: null, description: null }),
    );

    expect(text).toContain("Backend Engineer");
    expect(text).not.toMatch(/null|undefined/);
  });

  it("changes the hash when the missing description is filled in", () => {
    const missing = buildJob({ description: null });

    expect(jobHash(missing)).not.toBe(jobHash(buildJob()));
  });

  it("caps the description so the text stays under the model input limit", () => {
    const longDescription = "x".repeat(
      MAX_JOB_DESCRIPTION_CHARACTERS + EXCESS_DESCRIPTION_CHARACTERS,
    );

    const text = buildJobEmbeddingText(
      buildJob({ description: longDescription }),
    );

    expect(text.length).toBeLessThan(
      MAX_JOB_DESCRIPTION_CHARACTERS + TEXT_OVERHEAD_ALLOWANCE,
    );
    expect(MAX_JOB_DESCRIPTION_CHARACTERS).toBeLessThanOrEqual(
      MAX_SAFE_DESCRIPTION_CHARACTERS,
    );
  });

  it.each([
    ["starting on a pair boundary", ""],
    ["starting one code unit off a pair boundary", "a"],
  ])(
    "never leaves half of an emoji when the cap cuts a description %s",
    (_label, offset) => {
      const description = `${offset}${"\u{1F600}".repeat(MAX_JOB_DESCRIPTION_CHARACTERS)}`;

      const text = buildJobEmbeddingText(buildJob({ description }));

      expect(text).not.toMatch(
        /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/,
      );
      expect(text).toContain("\u{1F600}");
    },
  );

  it("ignores description changes beyond the cap but not inside it", () => {
    const prefix = "a".repeat(MAX_JOB_DESCRIPTION_CHARACTERS);
    const original = buildJob({ description: `${prefix}tail one` });

    const changedBeyondCap = buildJob({ description: `${prefix}tail two` });
    const changedInsideCap = buildJob({
      description: `b${prefix.slice(1)}tail one`,
    });

    expect(jobHash(changedBeyondCap)).toBe(jobHash(original));
    expect(jobHash(changedInsideCap)).not.toBe(jobHash(original));
  });
});

describe("profile embedding text", () => {
  const profile = {
    summary: "Backend developer who builds reliable APIs.",
    skills: ["TypeScript", "PostgreSQL", "AWS"],
    yearsExperience: 3,
  };

  it("gives the same text and hash for the same profile", () => {
    const first = buildProfileEmbeddingText(profile, NO_KNOWN_NAMES);
    const second = buildProfileEmbeddingText({ ...profile }, NO_KNOWN_NAMES);

    expect(second).toBe(first);
    expect(hashEmbeddingText(second)).toBe(hashEmbeddingText(first));
  });

  it("contains the summary, skills and years of experience", () => {
    const text = buildProfileEmbeddingText(profile, NO_KNOWN_NAMES);

    expect(text).toContain("Backend developer who builds reliable APIs.");
    expect(text).toContain("TypeScript");
    expect(text).toContain("PostgreSQL");
    expect(text).toContain("AWS");
    expect(text).toContain("3");
  });

  it("keeps the order of skills, so reordering changes the hash", () => {
    const reordered = {
      ...profile,
      skills: ["AWS", "PostgreSQL", "TypeScript"],
    };

    expect(
      hashEmbeddingText(buildProfileEmbeddingText(reordered, NO_KNOWN_NAMES)),
    ).not.toBe(
      hashEmbeddingText(buildProfileEmbeddingText(profile, NO_KNOWN_NAMES)),
    );
  });

  it.each([
    ["summary", { summary: "Frontend developer." }],
    ["skills", { skills: ["TypeScript"] }],
    ["years of experience", { yearsExperience: 4 }],
  ])("changes the hash when the %s changes", (_field, change) => {
    const changed = { ...profile, ...change };

    expect(
      hashEmbeddingText(buildProfileEmbeddingText(changed, NO_KNOWN_NAMES)),
    ).not.toBe(
      hashEmbeddingText(buildProfileEmbeddingText(profile, NO_KNOWN_NAMES)),
    );
  });

  it("builds text without placeholder words for a missing summary and experience", () => {
    const text = buildProfileEmbeddingText(
      { summary: null, skills: ["Go"], yearsExperience: null },
      NO_KNOWN_NAMES,
    );

    expect(text).toContain("Go");
    expect(text).not.toMatch(/null|undefined/);
  });

  it("removes contact details and known names before the text is built", () => {
    const text = buildProfileEmbeddingText(
      {
        summary:
          "Jane Doe here, reach me at jane.doe@example.com or 07700 900123.",
        skills: ["TypeScript", "https://linkedin.com/in/janedoe"],
        yearsExperience: 3,
      },
      { knownNames: ["Jane Doe"] },
    );

    expect(text).not.toContain("Jane Doe");
    expect(text).not.toContain("jane.doe@example.com");
    expect(text).not.toContain("900123");
    expect(text).not.toContain("linkedin.com");
    expect(text).toContain("TypeScript");
  });

  it("hashes the redacted text, so a changed email does not change the hash", () => {
    const withEmail = (email: string) => ({
      ...profile,
      summary: `${profile.summary} Contact ${email}.`,
    });

    expect(
      hashEmbeddingText(
        buildProfileEmbeddingText(
          withEmail("first@example.com"),
          NO_KNOWN_NAMES,
        ),
      ),
    ).toBe(
      hashEmbeddingText(
        buildProfileEmbeddingText(
          withEmail("second@example.com"),
          NO_KNOWN_NAMES,
        ),
      ),
    );
  });
});

describe("search embedding text", () => {
  const criteria = {
    roles: [
      { title: "backend engineer", yearsExperience: 3 },
      { title: "platform engineer" },
    ],
    skills: ["postgresql", "typescript"],
  };

  function searchHash(input: Parameters<typeof buildSearchEmbeddingText>[0]) {
    return hashEmbeddingText(buildSearchEmbeddingText(input, NO_KNOWN_NAMES));
  }

  it("gives the same text and hash for the same criteria", () => {
    const first = buildSearchEmbeddingText(criteria, NO_KNOWN_NAMES);
    const second = buildSearchEmbeddingText({ ...criteria }, NO_KNOWN_NAMES);

    expect(second).toBe(first);
    expect(hashEmbeddingText(second)).toBe(hashEmbeddingText(first));
  });

  it("writes each role with its own years on one line and no separate years line", () => {
    const text = buildSearchEmbeddingText(
      {
        roles: [
          { title: "Backend Engineer", yearsExperience: 5 },
          { title: "Data Engineer", yearsExperience: null },
          { title: "Intern", yearsExperience: 1 },
        ],
        skills: ["typescript"],
      },
      NO_KNOWN_NAMES,
    );

    expect(text).toBe(
      "Roles: Backend Engineer (5 years), Data Engineer, Intern (1 year)\nSkills: typescript",
    );
  });

  it.each([
    ["roles", { roles: [{ title: "data engineer", yearsExperience: 3 }] }],
    ["skills", { skills: ["go"] }],
    [
      "a role's years of experience",
      {
        roles: [
          { title: "backend engineer", yearsExperience: 8 },
          { title: "platform engineer" },
        ],
      },
    ],
  ])("changes the hash when the %s change", (_field, change) => {
    expect(searchHash({ ...criteria, ...change })).not.toBe(
      searchHash(criteria),
    );
  });

  it("ignores location, work mode and salary filters", () => {
    const base = {
      roles: [{ title: "Backend Engineer", yearsExperience: 3 }],
      skills: ["TypeScript"],
    };
    const filtered = canonicaliseCriteria({
      ...base,
      location: "london",
      workMode: "remote",
      minSalary: 60000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
    });
    const unfiltered = canonicaliseCriteria({
      ...base,
      location: "manchester",
      workMode: "in-office",
    });

    expect(searchHash(filtered)).toBe(searchHash(unfiltered));
    expect(buildSearchEmbeddingText(filtered, NO_KNOWN_NAMES)).not.toMatch(
      /london|remote|60000|GBP/i,
    );
  });

  it("gives the same hash for criteria that canonicalise to the same terms", () => {
    const first = canonicaliseCriteria({
      roles: [
        { title: "Platform Engineer" },
        { title: "backend engineer", yearsExperience: 2 },
      ],
      skills: ["TypeScript", "postgresql"],
      location: "london",
      workMode: "remote",
    });
    const second = canonicaliseCriteria({
      roles: [
        { title: "Backend Engineer ", yearsExperience: 2 },
        { title: "platform engineer" },
      ],
      skills: ["PostgreSQL", "typescript"],
      location: "london",
      workMode: "remote",
    });

    expect(searchHash(second)).toBe(searchHash(first));
  });

  it("removes contact details and known names typed into role titles and skills", () => {
    const text = buildSearchEmbeddingText(
      {
        roles: [
          { title: "backend engineer", yearsExperience: 3 },
          { title: "jane.doe@example.com", yearsExperience: 2 },
          { title: "Jane Doe" },
        ],
        skills: ["typescript", "call 07700 900123", "https://janedoe.dev"],
      },
      { knownNames: ["Jane Doe"] },
    );

    expect(text).not.toMatch(/@|example|900123|janedoe|jane/i);
    expect(text).toMatch(/^Roles: backend engineer \(3 years\)$/m);
    expect(text).toContain("typescript");
  });

  it("leaves out a list whose every item was only contact details", () => {
    const text = buildSearchEmbeddingText(
      {
        roles: [{ title: "backend engineer" }],
        skills: ["jane.doe@example.com"],
      },
      NO_KNOWN_NAMES,
    );

    expect(text).toBe("Roles: backend engineer");
  });
});
