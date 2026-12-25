// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type EmployerBoard } from "@/db/employer-schema";
import { LeverAdapter } from "@/lib/ats/lever";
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
import normalBoard from "@/__tests__/fixtures/lever/normal.json";
import emptyBoard from "@/__tests__/fixtures/lever/empty.json";
import missingOptionalFieldsBoard from "@/__tests__/fixtures/lever/missing-optional-fields.json";
import htmlWithScriptBoard from "@/__tests__/fixtures/lever/html-with-script.json";

const fetchMock = vi.fn<typeof fetch>();

function fetchBoardWith(
  body: unknown,
  board: EmployerBoard = buildBoard("lever"),
) {
  fetchMock.mockResolvedValue(jsonResponse(body));
  return new LeverAdapter().fetchBoard(board);
}

const [firstNormalPosting, secondNormalPosting] = normalBoard;

const expectedFirstJob: NormalisedJob = {
  externalSource: "lever",
  externalId: "b24fe5e5-dcb2-4238-a883-5fdb6bd404db",
  title: "Accounting Analyst, Content Accounting",
  seniority: "unknown",
  locationText: "New York, NY",
  locationScope: "unknown",
  locationPlaces: [],
  locationHints: ["US", "New York, NY"],
  workMode: "hybrid",
  salaryMin: 75645,
  salaryMax: 94556,
  salaryCurrency: "USD",
  salaryPeriod: "year",
  description:
    "Our Global Content Accounting Operations team makes sure the songwriters behind the music on Spotify are accurately accounted for and paid, everywhere in the world.\n\nWhat You'll do\n\n- Execute the monthly global content accounting close.\n- Partner with Technical Accounting, FP&A and Billing.\n\nWhere You'll Be\n\nThis role is based in New York.\n\nSpotify is an equal opportunity employer.",
  applyUrl:
    "https://jobs.lever.co/spotify/b24fe5e5-dcb2-4238-a883-5fdb6bd404db",
  postedAt: new Date("2026-11-13T10:27:28.197Z"),
};

const expectedSecondJob: NormalisedJob = {
  externalSource: "lever",
  externalId: "bcd66391-12eb-4b15-b938-2b5b844e4f2b",
  title: "Backend Engineer - Subscriptions",
  seniority: "unknown",
  locationText: "London",
  locationScope: "unknown",
  locationPlaces: [],
  locationHints: ["GB", "London", "Stockholm"],
  workMode: "hybrid",
  ...NO_SALARY,
  description:
    "At Spotify, our Subscriptions mission helps make the subscription experience seamless and reliable for millions of listeners around the world.\n\nWhat You'll Do\n\n- Design, build, and improve backend services that power Spotify's core subscription system.\n\nSpotify is an equal opportunity employer.",
  applyUrl:
    "https://jobs.lever.co/spotify/bcd66391-12eb-4b15-b938-2b5b844e4f2b",
  postedAt: new Date("2026-11-18T10:45:59.243Z"),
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

describe("LeverAdapter.fetchBoard", () => {
  it.each([
    ["global", "https://api.lever.co/v0/postings/acme%20labs%2Fuk?mode=json"],
    ["eu", "https://api.eu.lever.co/v0/postings/acme%20labs%2Fuk?mode=json"],
  ])(
    "requests the %s region's postings, URL-encoding the board token",
    async (region, expectedUrl) => {
      await fetchBoardWith(
        emptyBoard,
        buildBoard("lever", { region, boardToken: "acme labs/uk" }),
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(requestedUrl(fetchMock)).toBe(expectedUrl);
    },
  );

  it("maps every posting on a complete board to a NormalisedJob", async () => {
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

  it("maps absent or null location, created date, workplace type, salary and description to unknown values and keeps the job", async () => {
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
    [
      "a created date that is not epoch milliseconds",
      { createdAt: "2026-11-13T10:27:28Z" },
      "postedAt",
    ],
    [
      "description, lists and additional that are empty as text",
      { description: "<p></p>", lists: [], additional: "<div>&nbsp;</div>" },
      "description",
    ],
  ] as const)(
    "maps %s to null and keeps the snapshot complete",
    async (_case, override, field) => {
      const snapshot = await fetchBoardWith([
        { ...firstNormalPosting, ...override },
      ]);

      expect(snapshot.complete).toBe(true);
      expect(snapshot.jobs[0][field]).toBeNull();
    },
  );

  it.each([
    ["onsite", "in_office"],
    ["hybrid", "hybrid"],
    ["remote", "remote"],
    ["flexible", "unspecified"],
  ])(
    "maps workplace type %s to work mode %s",
    async (workplaceType, workMode) => {
      const snapshot = await fetchBoardWith([
        { ...firstNormalPosting, workplaceType },
      ]);

      expect(snapshot.jobs[0].workMode).toBe(workMode);
    },
  );

  it.each([
    [
      "a per-day wage",
      { min: 400, max: 550, currency: "GBP", interval: "per-day-wage" },
      {
        salaryMin: 400,
        salaryMax: 550,
        salaryCurrency: "GBP",
        salaryPeriod: "day",
      },
    ],
    [
      "a per-hour wage",
      { min: 25, max: 25, currency: "GBP", interval: "per-hour-wage" },
      {
        salaryMin: 25,
        salaryMax: 25,
        salaryCurrency: "GBP",
        salaryPeriod: "hour",
      },
    ],
    [
      "an unmappable per-month interval",
      { min: 5000, max: 6000, currency: "GBP", interval: "per-month-salary" },
      NO_SALARY,
    ],
    [
      "a currency that is not a three-letter code",
      { min: 50000, max: 60000, currency: "£", interval: "per-year-salary" },
      NO_SALARY,
    ],
    [
      "a minimum above the maximum",
      { min: 60000, max: 50000, currency: "GBP", interval: "per-year-salary" },
      NO_SALARY,
    ],
    [
      "an invalid amount",
      { min: 0, max: 50000, currency: "GBP", interval: "per-year-salary" },
      NO_SALARY,
    ],
  ])(
    "maps a salary range with %s and keeps the snapshot complete",
    async (_case, salaryRange, expectedSalary) => {
      const snapshot = await fetchBoardWith([
        { ...firstNormalPosting, salaryRange },
      ]);

      expect(snapshot.complete).toBe(true);
      expect(salaryOf(snapshot.jobs[0])).toEqual(expectedSalary);
    },
  );

  it("takes location hints from the country and all locations, trimmed, without blanks or duplicates", async () => {
    const snapshot = await fetchBoardWith([
      {
        ...firstNormalPosting,
        country: " GB ",
        categories: {
          location: "London",
          allLocations: ["London", " London ", "", "GB", "Manchester"],
        },
      },
    ]);

    expect(snapshot.jobs[0].locationHints).toEqual([
      "GB",
      "London",
      "Manchester",
    ]);
  });

  it.each([
    [
      "a numeric country",
      { country: 826, categories: { location: "New York, NY" } },
    ],
    [
      "all locations that is not an array",
      { categories: { location: "London", allLocations: "London" } },
    ],
  ])(
    "ignores %s in location hints and keeps the snapshot complete",
    async (_case, override) => {
      const snapshot = await fetchBoardWith([
        { ...firstNormalPosting, country: null, ...override },
      ]);

      expect(snapshot.complete).toBe(true);
      expect(snapshot.jobs[0].locationHints).toEqual([]);
    },
  );

  it("converts raw HTML to plain text without script content", async () => {
    const snapshot = await fetchBoardWith(htmlWithScriptBoard);

    expect(snapshot.jobs[0].description).toBe(
      "Build subscription services.\n\nApply today.",
    );
  });

  it("keeps div paragraphs inside a list on separate lines", async () => {
    const snapshot = await fetchBoardWith([
      {
        ...firstNormalPosting,
        description: "",
        lists: [
          { text: "Heading", content: "<div>Line A</div><div>Line B</div>" },
        ],
        additional: "",
      },
    ]);

    expect(snapshot.jobs[0].description).toBe("Heading\n\nLine A\nLine B");
  });

  it.each([
    ["missing id", { id: undefined }],
    ["missing text", { text: undefined }],
    [
      "a non-https hosted URL",
      {
        hostedUrl:
          "http://jobs.lever.co/spotify/b24fe5e5-dcb2-4238-a883-5fdb6bd404db",
      },
    ],
  ])(
    "skips a posting with %s and marks the snapshot incomplete",
    async (_case, override) => {
      const snapshot = await fetchBoardWith([
        { ...firstNormalPosting, ...override },
        secondNormalPosting,
      ]);

      expect(snapshot.complete).toBe(false);
      expect(snapshot.jobs.map((job) => job.externalId)).toEqual([
        "bcd66391-12eb-4b15-b938-2b5b844e4f2b",
      ]);
    },
  );

  it.each([
    ["an error object", { ok: false, error: "Document not found" }],
    ["an object wrapping postings", { postings: normalBoard }],
    ["null", null],
  ])("returns an incomplete empty snapshot for %s", async (_case, body) => {
    await expect(fetchBoardWith(body)).resolves.toEqual({
      complete: false,
      jobs: [],
    });
  });

  it("rejects a board in an unsupported region without making a request", async () => {
    const result = fetchBoardWith(
      normalBoard,
      buildBoard("lever", { region: "us" }),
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

    const result = new LeverAdapter().fetchBoard(buildBoard("lever"));
    const assertion = expect(result).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(TIME_TO_EXHAUST_RETRIES_MS);

    await assertion;
  });
});
