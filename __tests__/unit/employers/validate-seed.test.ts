// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { AshbyAdapter } from "@/lib/ats/ashby";
import { GreenhouseAdapter } from "@/lib/ats/greenhouse";
import { LeverAdapter } from "@/lib/ats/lever";
import seedData from "@/lib/employers/seed-data.json";
import { parseSeedData, type EmployerSeed } from "@/lib/employers/seed";
import { jsonResponse } from "../ats/provider-test-helpers";

const employers: EmployerSeed[] = [
  {
    name: "Example employer",
    websiteUrl: "https://example.com",
    sizeBand: "unknown",
    boards: [
      { provider: "ashby", region: "global", boardToken: "missing" },
      { provider: "greenhouse", region: "global", boardToken: "example" },
      { provider: "lever", region: "eu", boardToken: "empty" },
    ],
  },
];

const adapters = {
  ashby: new AshbyAdapter(),
  greenhouse: new GreenhouseAdapter(),
  lever: new LeverAdapter(),
};

const greenhouseJobs = [
  {
    id: 1,
    title: "Software Engineer",
    location: { name: "London, United Kingdom" },
    absolute_url: "https://example.com/careers/1",
  },
  {
    id: 2,
    title: "Data Analyst",
    location: { name: "Remote, Europe" },
    absolute_url: "https://job-boards.greenhouse.io/example/jobs/2",
  },
  {
    id: 3,
    title: "Product Manager",
    location: { name: "Sydney, Australia" },
    absolute_url: "https://job-boards.greenhouse.io/example/jobs/3",
  },
  {
    id: 4,
    title: "Designer",
    location: { name: "Bristol, United Kingdom" },
    absolute_url: "https://unrecognised.example/careers/4",
  },
];

const ukSalesJob = {
  id: 5,
  title: "Account Executive",
  location: { name: "London, United Kingdom" },
  absolute_url: "https://job-boards.greenhouse.io/example/jobs/5",
};

function mockBoards(
  greenhouseTotal: number,
  listedJobs: unknown[] = greenhouseJobs,
) {
  const responses = new Map([
    [
      "https://api.ashbyhq.com/posting-api/job-board/missing?includeCompensation=true",
      jsonResponse({}, 404),
    ],
    [
      "https://boards-api.greenhouse.io/v1/boards/example/jobs?content=true",
      jsonResponse({ jobs: listedJobs, meta: { total: greenhouseTotal } }),
    ],
    ["https://api.eu.lever.co/v0/postings/empty?mode=json", jsonResponse([])],
  ]);

  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input) => {
      const url = input instanceof Request ? input.url : String(input);
      const response = responses.get(url);
      if (!response) throw new Error(`Unexpected board URL: ${url}`);
      return response;
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

it("seeds at least 30 distinct employers across Greenhouse, Lever and Ashby", () => {
  const catalogue = parseSeedData(seedData)
    .map((employer) => ({
      ...employer,
      boards: employer.boards.filter((board) => !("disabledReason" in board)),
    }))
    .filter(({ boards }) => boards.length > 0);
  const names = new Set(catalogue.map(({ name }) => name.toLowerCase()));
  const providers = new Set(
    catalogue.flatMap(({ boards }) => boards.map(({ provider }) => provider)),
  );

  expect(names.size).toBeGreaterThanOrEqual(30);
  expect(names.size).toBe(catalogue.length);
  expect(providers).toEqual(new Set(["greenhouse", "lever", "ashby"]));
});

it("does not fetch boards marked retired in the seed", async () => {
  const { validateSeedBoards } = await import("@/lib/employers/validate-seed");
  const data = parseSeedData([
    {
      name: "Example employer",
      websiteUrl: "https://example.com",
      boards: [
        {
          provider: "ashby",
          region: "global",
          boardToken: "old",
          disabledReason: "retired",
        },
      ],
    },
  ]);
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(jsonResponse({}, 404));
  vi.stubGlobal("fetch", fetchMock);

  expect(await validateSeedBoards(data, adapters)).toEqual([]);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("validates every board after a failed fetch and counts searchable UK postings", async () => {
  const { validateSeedBoards } = await import("@/lib/employers/validate-seed");
  mockBoards(greenhouseJobs.length);

  const results = await validateSeedBoards(employers, adapters);

  expect(results).toMatchObject([
    {
      employerName: "Example employer",
      provider: "ashby",
      region: "global",
      boardToken: "missing",
      status: "failed",
      jobCount: null,
      ukJobCount: null,
    },
    {
      employerName: "Example employer",
      provider: "greenhouse",
      region: "global",
      boardToken: "example",
      status: "ok",
      jobCount: 4,
      ukJobCount: 2,
    },
    {
      employerName: "Example employer",
      provider: "lever",
      region: "eu",
      boardToken: "empty",
      status: "ok",
      jobCount: 0,
      ukJobCount: 0,
    },
  ]);
});

it("reports that an incomplete snapshot failed validation even with searchable UK postings", async () => {
  const { validateSeedBoards } = await import("@/lib/employers/validate-seed");
  mockBoards(greenhouseJobs.length + 1);

  const results = await validateSeedBoards(employers, adapters);

  expect(
    results.find(({ provider }) => provider === "greenhouse"),
  ).toMatchObject({
    status: "incomplete",
  });
});

it("counts searchable UK postings with tech titles separately from a UK sales posting", async () => {
  const { validateSeedBoards } = await import("@/lib/employers/validate-seed");
  const listedJobs = [...greenhouseJobs, ukSalesJob];
  mockBoards(listedJobs.length, listedJobs);

  const results = await validateSeedBoards(employers, adapters);

  expect(
    results.find(({ provider }) => provider === "greenhouse"),
  ).toMatchObject({
    status: "ok",
    jobCount: 5,
    ukJobCount: 3,
    techUkJobCount: 2,
  });
});

it("counts a posting as UK when only its office hints place it in the UK", async () => {
  const { validateSeedBoards } = await import("@/lib/employers/validate-seed");
  const hintOnlyUkJob = {
    id: 6,
    title: "Platform Engineer",
    location: { name: "N/A" },
    offices: [{ id: 7, name: "London", location: null }],
    absolute_url: "https://job-boards.greenhouse.io/example/jobs/6",
  };
  const listedJobs = [...greenhouseJobs, hintOnlyUkJob];
  mockBoards(listedJobs.length, listedJobs);

  const results = await validateSeedBoards(employers, adapters);

  expect(
    results.find(({ provider }) => provider === "greenhouse"),
  ).toMatchObject({ ukJobCount: 3, techUkJobCount: 3 });
});
