import { describe, expect, it } from "vitest";
import {
  browseEmployers,
  DEFAULT_DIRECTORY_QUERY,
  DIRECTORY_PAGE_SIZE,
  directoryOptions,
  pageEmployerJobs,
  type DirectoryEmployer,
  type DirectoryJob,
  type DirectoryQuery,
} from "@/lib/domain/employer-browse";

function job(overrides: Partial<DirectoryJob> = {}): DirectoryJob {
  return {
    jobId: "job-1",
    title: "Software Engineer",
    locationText: "London",
    applyUrl: null,
    workMode: "in_office",
    locationScope: "uk",
    jobLocationKeys: ["london"],
    seniority: "mid",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    firstSeenAt: "2026-12-01T09:00:00.000Z",
    skills: [],
    ...overrides,
  };
}

function employer(
  name: string,
  jobs: DirectoryJob[],
  profile: Partial<DirectoryEmployer> = {},
): DirectoryEmployer {
  return {
    employerId: name.toLowerCase(),
    name,
    websiteUrl: null,
    lastCheckedAt: null,
    sector: null,
    sizeBand: "unknown",
    sponsorRegister: null,
    jobs,
    ...profile,
  };
}

function query(overrides: Partial<DirectoryQuery> = {}): DirectoryQuery {
  return { ...DEFAULT_DIRECTORY_QUERY, ...overrides };
}

function names(employers: DirectoryEmployer[], overrides = {}) {
  return browseEmployers(employers, query(overrides)).rows.map(
    (row) => row.name,
  );
}

describe("browseEmployers summaries", () => {
  it("summarises an employer's open roles", () => {
    const [row] = browseEmployers(
      [
        employer("Acme", [
          job({
            workMode: "remote",
            salaryMax: 90_000,
            salaryCurrency: "GBP",
            salaryPeriod: "year",
            skills: ["TypeScript", "React"],
          }),
          job({
            workMode: "hybrid",
            salaryMin: 70_000,
            salaryCurrency: "GBP",
            salaryPeriod: "year",
            skills: ["TypeScript", "AWS"],
          }),
          job({ locationScope: "remote_uk_eligible", skills: ["TypeScript"] }),
          job({
            salaryMin: 600,
            salaryCurrency: "GBP",
            salaryPeriod: "day",
            skills: ["AWS"],
          }),
        ]),
      ],
      query(),
    ).rows;

    expect(row.totalRoleCount).toBe(4);
    expect(row.summary).toEqual({
      roleCount: 4,
      remoteCount: 2,
      hybridCount: 1,
      inOfficeCount: 1,
      payCount: 3,
      topYearlyPay: 90_000,
      newestRoleAt: "2026-12-01T09:00:00.000Z",
      topSkills: ["TypeScript", "AWS", "React"],
    });
  });

  it("keeps employers with no open roles unless a role filter is on", () => {
    const employers = [employer("Acme", [job()]), employer("Quiet", [])];

    expect(names(employers)).toEqual(["Acme", "Quiet"]);
    expect(names(employers, { role: "software engineer" })).toEqual(["Acme"]);
  });
});

describe("browseEmployers filters", () => {
  const employers = [
    employer("Remote Co", [
      job({ title: "Backend Engineer", workMode: "remote" }),
    ]),
    employer("Hybrid Co", [
      job({
        title: "Data Scientist",
        workMode: "hybrid",
        jobLocationKeys: ["manchester"],
        seniority: "senior",
        salaryMin: 80_000,
        salaryCurrency: "GBP",
        salaryPeriod: "year",
        skills: ["Python"],
      }),
    ]),
    employer("Office Co", [
      job({ title: "Junior Developer", seniority: "junior" }),
      job({ title: "Graduate Engineer", seniority: "intern" }),
    ]),
  ];

  it.each([
    [
      "a role title or its family",
      { role: "software engineer" },
      ["Remote Co"],
    ],
    [
      "a town, counting remote-friendly roles",
      { location: "manchester" },
      ["Hybrid Co", "Remote Co"],
    ],
    ["remote roles", { remote: true }, ["Remote Co"]],
    [
      "remote or hybrid roles",
      { remote: true, hybrid: true },
      ["Hybrid Co", "Remote Co"],
    ],
    ["published pay", { showsPay: true }, ["Hybrid Co"]],
    [
      "a level, with interns counted as junior",
      { level: "junior" },
      ["Office Co"],
    ],
    ["a skill, ignoring case", { skill: "python" }, ["Hybrid Co"]],
  ])("matches %s", (_, filters, expected) => {
    expect(names(employers, filters)).toEqual(expected);
  });

  it("needs one role to meet every filter at once", () => {
    expect(names(employers, { showsPay: true, remote: true })).toEqual([]);
  });

  it("summarises only the matching roles", () => {
    const [row] = browseEmployers(employers, query({ level: "junior" })).rows;

    expect(row.totalRoleCount).toBe(2);
    expect(row.summary.roleCount).toBe(2);
    expect(
      browseEmployers(employers, query({ role: "junior developer" })).rows[0]
        .summary,
    ).toMatchObject({ roleCount: 1 });
  });
});

describe("browseEmployers sorts", () => {
  const employers = [
    employer("Beta", [
      job({ firstSeenAt: "2026-12-05T09:00:00.000Z", workMode: "remote" }),
    ]),
    employer("alpha", [
      job({
        salaryMax: 120_000,
        salaryCurrency: "GBP",
        salaryPeriod: "year",
      }),
      job({ salaryMin: 900, salaryCurrency: "GBP", salaryPeriod: "day" }),
    ]),
    employer("Gamma", [
      job({ salaryMax: 150_000, salaryCurrency: "USD", salaryPeriod: "year" }),
      job({ workMode: "remote" }),
      job({ workMode: "remote" }),
    ]),
    employer("Delta", []),
  ];

  it.each([
    ["name", ["alpha", "Beta", "Delta", "Gamma"]],
    ["roles", ["Gamma", "alpha", "Beta", "Delta"]],
    ["recent", ["Beta", "alpha", "Gamma", "Delta"]],
    ["pay", ["alpha", "Beta", "Delta", "Gamma"]],
    ["remote", ["Gamma", "Beta", "alpha", "Delta"]],
  ] as const)("sorts by %s", (sort, expected) => {
    expect(names(employers, { sort })).toEqual(expected);
  });
});

describe("browseEmployers employer filters and size sort", () => {
  const employers = [
    employer("Bank", [job()], {
      sector: "fintech",
      sizeBand: "enterprise",
      sponsorRegister: { listed: true, checkedOn: "2026-12-26" },
    }),
    employer("Lab", [], { sector: "ai_data", sizeBand: "startup" }),
    employer("Pay", [job()], {
      sector: "fintech",
      sizeBand: "scaleup",
      sponsorRegister: { listed: false, checkedOn: "2026-12-26" },
    }),
    employer("Mystery", [job()]),
  ];

  it.each([
    ["a sector", { sector: "fintech" }, ["Bank", "Pay"]],
    [
      "a size band, keeping employers with no open roles",
      { size: "startup" },
      ["Lab"],
    ],
    ["employers on the sponsor register", { sponsor: true }, ["Bank"]],
    [
      "employer and role filters together",
      { sector: "ai_data", remote: true },
      [],
    ],
  ] as const)("matches %s", (_, filters, expected) => {
    expect(names(employers, filters)).toEqual(expected);
  });

  it("counts an employer filter as filtering without changing the role label", () => {
    const result = browseEmployers(employers, query({ sector: "fintech" }));

    expect(result).toMatchObject({
      filtered: true,
      rolesFiltered: false,
      matchCount: 2,
    });
  });

  it("sorts by size, largest first and unknown last", () => {
    expect(names(employers, { sort: "size" })).toEqual([
      "Bank",
      "Pay",
      "Lab",
      "Mystery",
    ]);
  });
});

describe("browseEmployers paging", () => {
  const employers: DirectoryEmployer[] = [];
  for (let index = 0; index < DIRECTORY_PAGE_SIZE + 3; index += 1) {
    const name = `Employer ${String(index).padStart(2, "0")}`;
    employers.push(employer(name, [job()]));
  }

  it("serves one page and counts the matches", () => {
    const result = browseEmployers(employers, query({ page: 2 }));

    expect(result.rows.map((row) => row.name)).toEqual([
      "Employer 20",
      "Employer 21",
      "Employer 22",
    ]);
    expect(result).toMatchObject({
      page: 2,
      pageCount: 2,
      matchCount: DIRECTORY_PAGE_SIZE + 3,
      employerCount: DIRECTORY_PAGE_SIZE + 3,
      filtered: false,
      rolesFiltered: false,
    });
  });

  it("serves the last page for a page past the end", () => {
    expect(browseEmployers(employers, query({ page: 9 })).page).toBe(2);
  });

  it("serves page 1 when nothing matches", () => {
    const result = browseEmployers(
      employers,
      query({ skill: "Cobol", page: 3 }),
    );

    expect(result).toMatchObject({
      rows: [],
      page: 1,
      pageCount: 1,
      matchCount: 0,
      filtered: true,
    });
  });
});

describe("directoryOptions", () => {
  it("lists the towns and skills the open roles name", () => {
    const options = directoryOptions([
      employer("Acme", [
        job({ jobLocationKeys: ["manchester", "london"], skills: ["React"] }),
      ]),
      employer("Beta", [job({ jobLocationKeys: ["london"], skills: ["AWS"] })]),
    ]);

    expect(options.locations.map((place) => place.key)).toEqual([
      "london",
      "manchester",
    ]);
    expect(options.locations[0].name).toBe("London");
    expect(options.skills).toEqual(["AWS", "React"]);
  });
});

describe("pageEmployerJobs", () => {
  it("lists the newest roles first, then by title", () => {
    const result = pageEmployerJobs(
      [
        job({
          jobId: "old",
          title: "A",
          firstSeenAt: "2026-12-01T09:00:00.000Z",
        }),
        job({
          jobId: "new-b",
          title: "B",
          firstSeenAt: "2026-12-05T09:00:00.000Z",
        }),
        job({
          jobId: "new-a",
          title: "a",
          firstSeenAt: "2026-12-05T09:00:00.000Z",
        }),
      ],
      1,
    );

    expect(result.jobs.map((role) => role.jobId)).toEqual([
      "new-a",
      "new-b",
      "old",
    ]);
    expect(result).toMatchObject({ page: 1, pageCount: 1 });
  });

  it("serves one page of roles, and the last page for a page past the end", () => {
    const roles: DirectoryJob[] = [];
    for (let index = 0; index < DIRECTORY_PAGE_SIZE + 2; index += 1) {
      roles.push(
        job({
          jobId: `job-${index}`,
          title: `Role ${String(index).padStart(2, "0")}`,
        }),
      );
    }

    const result = pageEmployerJobs(roles, 7);

    expect(result.page).toBe(2);
    expect(result.pageCount).toBe(2);
    expect(result.jobs.map((role) => role.jobId)).toEqual(["job-20", "job-21"]);
  });
});
