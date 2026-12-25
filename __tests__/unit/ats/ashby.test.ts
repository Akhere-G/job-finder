// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type EmployerBoard } from "@/db/employer-schema";
import { AshbyAdapter } from "@/lib/ats/ashby";
import { type NormalisedJob } from "@/lib/ats/job-schema";
import {
  NO_SALARY,
  TIME_TO_EXHAUST_RETRIES_MS,
  abortableNeverResolvingFetch,
  buildBoard,
  jsonResponse,
  requestedUrl,
  salaryOf,
} from "@/__tests__/unit/ats/provider-test-helpers";
import normalBoard from "@/__tests__/fixtures/ashby/normal.json";
import emptyBoard from "@/__tests__/fixtures/ashby/empty.json";
import missingOptionalFieldsBoard from "@/__tests__/fixtures/ashby/missing-optional-fields.json";
import htmlWithScriptBoard from "@/__tests__/fixtures/ashby/html-with-script.json";

const fetchMock = vi.fn<typeof fetch>();

function fetchBoardWith(
  body: unknown,
  board: EmployerBoard = buildBoard("ashby"),
) {
  fetchMock.mockResolvedValue(jsonResponse(body));
  return new AshbyAdapter().fetchBoard(board);
}

function boardWithJobs(jobs: unknown[]) {
  return { apiVersion: normalBoard.apiVersion, jobs };
}

const EQUITY_COMPONENT = {
  compensationType: "EquityPercentage",
  interval: "NONE",
  currencyCode: null,
  minValue: null,
  maxValue: null,
};

function salaryComponent(overrides: Record<string, unknown> = {}) {
  return {
    compensationType: "Salary",
    interval: "1 YEAR",
    currencyCode: "GBP",
    minValue: 60000,
    maxValue: 80000,
    ...overrides,
  };
}

const [firstNormalJob, secondNormalJob] = normalBoard.jobs;

const expectedFirstJob: NormalisedJob = {
  externalSource: "ashby",
  externalId: "0020099f-9bb3-4da9-9808-4556564f5301",
  title: "Staff Software Engineer, Product Engineering - UK",
  seniority: "unknown",
  locationText: "United Kingdom",
  locationScope: "unknown",
  locationPlaces: [],
  locationHints: ["United Kingdom", "London"],
  workMode: "remote",
  salaryMin: 151000,
  salaryMax: 246000,
  salaryCurrency: "GBP",
  salaryPeriod: "year",
  description:
    "Hi, I’m Abhik, Ashby's Co-Founder and CTO.\n\nWhat you'll do\n\n- Ship features end-to-end\n\n- Build reusable building blocks",
  applyUrl:
    "https://jobs.ashbyhq.com/Ashby/0020099f-9bb3-4da9-9808-4556564f5301",
  postedAt: new Date("2026-04-30T19:45:49.508+00:00"),
};

const expectedSecondJob: NormalisedJob = {
  externalSource: "ashby",
  externalId: "7458d4e9-da2e-47bd-98cb-adfda43d42b2",
  title: "Engineering Manager - EU",
  seniority: "unknown",
  locationText: "Remote - European Union",
  locationScope: "unknown",
  locationPlaces: [],
  locationHints: ["European Union", "Spain"],
  workMode: "remote",
  salaryMin: 150000,
  salaryMax: 250000,
  salaryCurrency: "EUR",
  salaryPeriod: "year",
  description:
    "How do you feel about software engineers writing product specs and making product decisions?",
  applyUrl:
    "https://jobs.ashbyhq.com/Ashby/7458d4e9-da2e-47bd-98cb-adfda43d42b2",
  postedAt: new Date("2024-03-04T14:29:08.532+00:00"),
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("AshbyAdapter.fetchBoard", () => {
  it("requests the job board with compensation, URL-encoding the board token", async () => {
    await fetchBoardWith(
      emptyBoard,
      buildBoard("ashby", { boardToken: "acme labs/uk" }),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestedUrl(fetchMock)).toBe(
      "https://api.ashbyhq.com/posting-api/job-board/acme%20labs%2Fuk?includeCompensation=true",
    );
  });

  it("maps every listed job on a complete board to a NormalisedJob with its published salary", async () => {
    await expect(fetchBoardWith(normalBoard)).resolves.toEqual({
      complete: true,
      jobs: [expectedFirstJob, expectedSecondJob],
    });
  });

  it("returns a complete snapshot with no jobs for an empty board", async () => {
    await expect(fetchBoardWith(emptyBoard)).resolves.toEqual({
      complete: true,
      jobs: [],
    });
  });

  it("maps absent or null location, publish date, workplace type, compensation and description to unknown values and keeps the job", async () => {
    const snapshot = await fetchBoardWith(missingOptionalFieldsBoard);

    const missingValues = {
      locationText: null,
      locationHints: [],
      postedAt: null,
      workMode: "unspecified",
      ...NO_SALARY,
      description: null,
    };
    expect(snapshot.complete).toBe(true);
    expect(snapshot.jobs).toEqual([
      { ...expectedFirstJob, ...missingValues },
      { ...expectedSecondJob, ...missingValues },
    ]);
  });

  it.each([
    ["an unparseable publish date", { publishedAt: "not a date" }, "postedAt"],
    [
      "a description that is empty as text",
      { descriptionHtml: "<p></p>" },
      "description",
    ],
  ] as const)(
    "maps %s to null and keeps the snapshot complete",
    async (_case, override, field) => {
      const snapshot = await fetchBoardWith(
        boardWithJobs([{ ...firstNormalJob, ...override }]),
      );

      expect(snapshot.complete).toBe(true);
      expect(snapshot.jobs[0][field]).toBeNull();
    },
  );

  it.each([
    ["OnSite", "in_office"],
    ["Hybrid", "hybrid"],
    ["Remote", "remote"],
    ["Flexible", "unspecified"],
  ])(
    "maps workplace type %s to work mode %s",
    async (workplaceType, workMode) => {
      const snapshot = await fetchBoardWith(
        boardWithJobs([{ ...firstNormalJob, workplaceType }]),
      );

      expect(snapshot.jobs[0].workMode).toBe(workMode);
    },
  );

  it.each([
    [
      "a daily salary",
      [salaryComponent({ interval: "1 DAY", minValue: 400, maxValue: 550 })],
      {
        salaryMin: 400,
        salaryMax: 550,
        salaryCurrency: "GBP",
        salaryPeriod: "day",
      },
    ],
    [
      "an hourly salary",
      [salaryComponent({ interval: "1 HOUR", minValue: 25, maxValue: 30 })],
      {
        salaryMin: 25,
        salaryMax: 30,
        salaryCurrency: "GBP",
        salaryPeriod: "hour",
      },
    ],
    ["no salary component", [EQUITY_COMPONENT], NO_SALARY],
    [
      "more than one salary component",
      [
        salaryComponent(),
        salaryComponent({ currencyCode: "USD", minValue: 90000 }),
      ],
      NO_SALARY,
    ],
    [
      "an unmappable monthly interval",
      [salaryComponent({ interval: "1 MONTH" })],
      NO_SALARY,
    ],
    [
      "a currency that is not a three-letter code",
      [salaryComponent({ currencyCode: "£" })],
      NO_SALARY,
    ],
    [
      "a minimum above the maximum",
      [salaryComponent({ minValue: 90000, maxValue: 80000 })],
      NO_SALARY,
    ],
    ["an invalid amount", [salaryComponent({ minValue: 60000.5 })], NO_SALARY],
  ])(
    "maps compensation with %s and keeps the snapshot complete",
    async (_case, summaryComponents, expectedSalary) => {
      const snapshot = await fetchBoardWith(
        boardWithJobs([
          {
            ...firstNormalJob,
            compensation: { ...firstNormalJob.compensation, summaryComponents },
          },
        ]),
      );

      expect(snapshot.complete).toBe(true);
      expect(salaryOf(snapshot.jobs[0])).toEqual(expectedSalary);
    },
  );

  it("drops an empty address country from location hints", async () => {
    const snapshot = await fetchBoardWith(
      boardWithJobs([
        {
          ...firstNormalJob,
          address: { postalAddress: { addressCountry: "" } },
          secondaryLocations: [
            {
              location: " Manchester ",
              address: { postalAddress: { addressCountry: " " } },
            },
          ],
        },
      ]),
    );

    expect(snapshot.jobs[0].locationHints).toEqual(["Manchester"]);
  });

  it.each([
    [
      "an address that is a string",
      { address: "London", secondaryLocations: [] },
    ],
    [
      "secondary locations that is not an array",
      { address: null, secondaryLocations: "London" },
    ],
  ])(
    "ignores %s in location hints and keeps the snapshot complete",
    async (_case, override) => {
      const snapshot = await fetchBoardWith(
        boardWithJobs([{ ...firstNormalJob, ...override }]),
      );

      expect(snapshot.complete).toBe(true);
      expect(snapshot.jobs[0].locationHints).toEqual([]);
    },
  );

  it("converts description HTML to plain text without script content", async () => {
    const snapshot = await fetchBoardWith(htmlWithScriptBoard);

    expect(snapshot.jobs[0].description).toBe(
      "Ship features end-to-end.\n\nApply today.",
    );
  });

  it("leaves out unlisted jobs and keeps the snapshot complete", async () => {
    const snapshot = await fetchBoardWith(
      boardWithJobs([{ ...firstNormalJob, isListed: false }, secondNormalJob]),
    );

    expect(snapshot).toEqual({ complete: true, jobs: [expectedSecondJob] });
  });

  it.each([
    ["missing id", { id: undefined }],
    ["missing title", { title: undefined }],
    [
      "a non-https job URL",
      {
        jobUrl:
          "http://jobs.ashbyhq.com/Ashby/0020099f-9bb3-4da9-9808-4556564f5301",
      },
    ],
  ])(
    "skips a job with %s and marks the snapshot incomplete",
    async (_case, override) => {
      const snapshot = await fetchBoardWith(
        boardWithJobs([{ ...firstNormalJob, ...override }, secondNormalJob]),
      );

      expect(snapshot.complete).toBe(false);
      expect(snapshot.jobs.map((job) => job.externalId)).toEqual([
        "7458d4e9-da2e-47bd-98cb-adfda43d42b2",
      ]);
    },
  );

  it.each([
    ["an object without jobs", { apiVersion: "1" }],
    ["jobs that is not an array", { apiVersion: "1", jobs: "none" }],
    ["a top-level array", normalBoard.jobs],
  ])("returns an incomplete empty snapshot for %s", async (_case, body) => {
    await expect(fetchBoardWith(body)).resolves.toEqual({
      complete: false,
      jobs: [],
    });
  });

  it("rejects a board outside the global region without making a request", async () => {
    const result = fetchBoardWith(
      normalBoard,
      buildBoard("ashby", { region: "eu" }),
    );

    await expect(result).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [
      "429 on every attempt",
      async () => jsonResponse({ error: "rate limited" }, 429),
    ],
    [
      "500 on every attempt",
      async () => jsonResponse({ error: "server error" }, 500),
    ],
    ["a request timeout", abortableNeverResolvingFetch],
  ])("rejects when the provider returns %s", async (_case, implementation) => {
    fetchMock.mockImplementation(implementation);

    const result = new AshbyAdapter().fetchBoard(buildBoard("ashby"));
    const assertion = expect(result).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(TIME_TO_EXHAUST_RETRIES_MS);

    await assertion;
  });
});
