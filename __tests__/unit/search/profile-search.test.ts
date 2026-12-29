import { describe, expect, it } from "vitest";
import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  jobDistanceMiles,
  profileExperienceNote,
  profileSearchValues,
  searchOrigin,
  toSearchScoringProfile,
} from "@/lib/search/profile-search";
import { parseSearchValues } from "@/lib/search/search-query";
import { NO_MATCH_PREFERENCES } from "@/lib/domain/scoring/rules-v3-types";

const STORED: StoredProfileDetails = {
  profile: {
    summary: "Frontend engineer",
    version: 3,
    onboardedAt: null,
    targetRoles: ["Frontend Engineer", "React Developer"],
    minimumPay: 50_000,
    payCurrency: "GBP",
    payPeriod: "year",
    homeTownKey: "reading",
    maxDistanceMiles: 50,
    willingToRelocate: true,
    workModes: ["hybrid"],
    extraSkills: ["GraphQL"],
    desiredSectors: [],
    unwantedSectors: [],
    companyValues: [],
    companySizes: [],
    needsVisaSponsorship: false,
    employmentTypes: [],
  },
  experiences: [
    {
      title: "Frontend Engineer",
      company: "Ocado",
      description: "Built React apps",
      startMonth: "2022-01-01",
      endMonth: null,
      skills: ["React", "TypeScript"],
    },
  ],
  projects: [{ name: "Site", description: "Portfolio", skills: ["Next.js"] }],
};

describe("profileSearchValues", () => {
  it("prefills roles, location, work mode and pay that parse as criteria", () => {
    const values = profileSearchValues(STORED);
    const criteria = parseSearchValues(values);

    expect(criteria.success).toBe(true);
    expect(criteria.data).toMatchObject({
      roles: [{ title: "Frontend Engineer" }, { title: "React Developer" }],
      location: "reading",
      workMode: "hybrid",
      minSalary: 50_000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
    });
  });

  it("falls back to the whole UK, any work mode and no pay when the profile has none", () => {
    const values = profileSearchValues({
      ...STORED,
      profile: {
        ...STORED.profile,
        homeTownKey: "tadley",
        workModes: ["hybrid", "remote"],
        minimumPay: null,
        payCurrency: null,
        payPeriod: null,
      },
    });

    expect(values).toMatchObject({
      location: "uk",
      workMode: "unspecified",
      minSalary: "",
    });
  });
});

describe("toSearchScoringProfile", () => {
  const criteria = searchCriteriaSchema.parse({
    roles: [{ title: "Platform Engineer" }],
    location: "london",
    workMode: "remote",
    minSalary: 400,
    salaryPeriod: "day",
    salaryCurrency: "GBP",
  });

  it("takes roles, pay and work mode from the search and experience from the profile", () => {
    expect(toSearchScoringProfile(STORED, criteria)).toEqual({
      targetRoles: ["Platform Engineer"],
      minimumPay: 400,
      payCurrency: "GBP",
      payPeriod: "day",
      homeTownKey: "reading",
      maxDistanceMiles: 50,
      willingToRelocate: true,
      workModes: ["remote"],
      experiences: [
        {
          title: "Frontend Engineer",
          startMonth: "2022-01-01",
          endMonth: null,
          isCurrent: true,
          skills: ["React", "TypeScript"],
        },
      ],
      projects: STORED.projects,
      extraSkills: ["GraphQL"],
      ...NO_MATCH_PREFERENCES,
    });
  });

  it("drops an hourly minimum and treats any work mode as no preference", () => {
    const scoring = toSearchScoringProfile(
      STORED,
      searchCriteriaSchema.parse({
        roles: [{ title: "Platform Engineer" }],
        location: "uk",
        workMode: "unspecified",
        minSalary: 30,
        salaryPeriod: "hour",
        salaryCurrency: "GBP",
      }),
    );

    expect(scoring).toMatchObject({
      minimumPay: null,
      payPeriod: null,
      workModes: [],
    });
  });
});

describe("searchOrigin", () => {
  it("measures from the profile's home town, else from a searched town", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Platform Engineer" }],
      location: "london",
      workMode: "remote",
    });

    expect(searchOrigin(STORED, criteria)).toBe("reading");
    expect(searchOrigin(null, criteria)).toBe("london");
    expect(searchOrigin(null, { ...criteria, location: "scotland" })).toBe(
      null,
    );
  });
});

describe("jobDistanceMiles", () => {
  const office = {
    locationScope: "uk",
    workMode: "in_office",
    jobLocationKeys: ["london"],
  } as const;

  it("measures to the nearest job place and counts remote work as zero", () => {
    expect(jobDistanceMiles("reading", office)).toBeGreaterThan(30);
    expect(jobDistanceMiles("london", office)).toBe(0);
    expect(jobDistanceMiles(null, { ...office, workMode: "remote" })).toBe(0);
  });

  it("is unknown without an origin or a known job place", () => {
    expect(jobDistanceMiles(null, office)).toBeNull();
    expect(
      jobDistanceMiles("reading", { ...office, jobLocationKeys: [] }),
    ).toBeNull();
  });
});

describe("profileExperienceNote", () => {
  const NOW = new Date("2026-12-26T09:00:00Z");

  function withExperiences(
    experiences: StoredProfileDetails["experiences"],
  ): StoredProfileDetails {
    return { ...STORED, experiences };
  }

  function experience(
    title: string,
    startMonth: string,
    endMonth: string | null,
  ): StoredProfileDetails["experiences"][number] {
    return {
      title,
      company: null,
      description: "",
      startMonth,
      endMonth,
      skills: [],
    };
  }

  it("names each past role with its years, most years first", () => {
    expect(
      profileExperienceNote(
        withExperiences([
          experience("Frontend Engineer", "2024-01-01", null),
          experience("Backend Engineer", "2018-01-01", "2023-12-01"),
        ]),
        NOW,
      ),
    ).toBe(
      "Matching on your experience: Backend Engineer, 6 years; Frontend Engineer, 2 years.",
    );
  });

  it("adds up roles with the same title and says when it is under a year", () => {
    expect(
      profileExperienceNote(
        withExperiences([
          experience("Data Analyst", "2026-06-01", null),
          experience("QA Engineer", "2020-01-01", "2021-06-01"),
          experience("qa engineer", "2022-01-01", "2022-12-01"),
        ]),
        NOW,
      ),
    ).toBe(
      "Matching on your experience: QA Engineer, 2 years; Data Analyst, less than a year.",
    );
  });

  it("names at most three roles", () => {
    const note = profileExperienceNote(
      withExperiences([
        experience("A Engineer", "2016-01-01", "2017-12-01"),
        experience("B Engineer", "2018-01-01", "2019-12-01"),
        experience("C Engineer", "2020-01-01", "2021-12-01"),
        experience("D Engineer", "2022-01-01", null),
      ]),
      NOW,
    );

    expect(note).toMatch(/and 1 more role\.$/);
  });

  it("says nothing for a profile with no experience", () => {
    expect(profileExperienceNote(withExperiences([]), NOW)).toBeNull();
  });
});
