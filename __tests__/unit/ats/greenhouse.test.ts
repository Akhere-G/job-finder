// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type EmployerBoard } from "@/db/employer-schema";
import { GreenhouseAdapter } from "@/lib/ats/greenhouse";
import { TOTAL_TIMEOUT_MS } from "@/lib/ats/http";
import { type NormalisedJob } from "@/lib/ats/job-schema";
import normalBoard from "@/__tests__/fixtures/greenhouse/normal.json";
import emptyBoard from "@/__tests__/fixtures/greenhouse/empty.json";
import missingOptionalFieldsBoard from "@/__tests__/fixtures/greenhouse/missing-optional-fields.json";
import escapedScriptBoard from "@/__tests__/fixtures/greenhouse/escaped-script.json";

const FIXED_TIMESTAMP = new Date("2026-12-01T00:00:00Z");
const TIME_TO_EXHAUST_RETRIES_MS = TOTAL_TIMEOUT_MS * 2;

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function buildBoard(overrides: Partial<EmployerBoard> = {}): EmployerBoard {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    employerId: "00000000-0000-4000-8000-000000000002",
    provider: "greenhouse",
    region: "global",
    boardToken: "greenhouse",
    active: true,
    disabledReason: null,
    lastAttemptAt: null,
    lastSuccessfulFetchAt: null,
    lastFetchStatus: null,
    lastFetchError: null,
    consecutiveFailures: 0,
    fetchLeaseExpiresAt: null,
    fetchLeaseToken: null,
    createdAt: FIXED_TIMESTAMP,
    updatedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

function fetchBoardWith(body: unknown, board: EmployerBoard = buildBoard()) {
  fetchMock.mockResolvedValue(jsonResponse(body));
  return new GreenhouseAdapter().fetchBoard(board);
}

function requestedUrl(): string {
  const input = fetchMock.mock.calls[0][0];
  return input instanceof Request ? input.url : String(input);
}

function abortableNeverResolvingFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const signal = input instanceof Request ? input.signal : init?.signal;
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
  });
}

const [firstNormalJob, secondNormalJob] = normalBoard.jobs;

const expectedFirstJob: NormalisedJob = {
  externalSource: "greenhouse",
  externalId: "8354007",
  title: "Enterprise Account Manager",
  seniority: "unknown",
  locationText: "Anywhere in the United States",
  locationScope: "unknown",
  locationPlaces: [],
  workMode: "unspecified",
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
  description:
    "Greenhouse is the first Orchestrated Hiring Ecosystem. Our mission is to make every company great at hiring.\n\nWhat you’ll do\n\n- Grow enterprise accounts\n- Partner with Sales & Support",
  applyUrl:
    "https://job-boards.greenhouse.io/greenhouse/jobs/8354007?gh_jid=8354007",
  postedAt: new Date("2026-11-19T12:09:39-05:00"),
};

const expectedSecondJob: NormalisedJob = {
  externalSource: "greenhouse",
  externalId: "8234044",
  title: "Enterprise Sales Development Representative",
  seniority: "unknown",
  locationText: "Anywhere in the United States",
  locationScope: "unknown",
  locationPlaces: [],
  workMode: "unspecified",
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
  description:
    "Greenhouse is the first Orchestrated Hiring Ecosystem.\n\nBook meetings with enterprise prospects.",
  applyUrl:
    "https://job-boards.greenhouse.io/greenhouse/jobs/8234044?gh_jid=8234044",
  postedAt: new Date("2026-09-28T09:18:45-04:00"),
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

describe("GreenhouseAdapter.fetchBoard", () => {
  it("requests the board's jobs with content, URL-encoding the board token", async () => {
    await fetchBoardWith(
      emptyBoard,
      buildBoard({ boardToken: "acme labs/uk" }),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestedUrl()).toBe(
      "https://boards-api.greenhouse.io/v1/boards/acme%20labs%2Fuk/jobs?content=true",
    );
  });

  it("maps every job on a complete board to a NormalisedJob", async () => {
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

  it("maps absent or null location, publish date and content to null and keeps the job", async () => {
    const snapshot = await fetchBoardWith(missingOptionalFieldsBoard);

    expect(snapshot.complete).toBe(true);
    expect(snapshot.jobs).toEqual([
      {
        ...expectedFirstJob,
        locationText: null,
        postedAt: null,
        description: null,
      },
      {
        ...expectedSecondJob,
        locationText: null,
        postedAt: null,
        description: null,
      },
    ]);
  });

  it.each([
    ["an empty publish date", { first_published: "" }, "postedAt"],
    [
      "an unparseable publish date",
      { first_published: "not a date" },
      "postedAt",
    ],
    ["a numeric publish date", { first_published: 0 }, "postedAt"],
    [
      "a location with a null name",
      { location: { name: null } },
      "locationText",
    ],
    [
      "content that is empty as text",
      { content: "&lt;p&gt;&lt;/p&gt;" },
      "description",
    ],
  ] as const)(
    "maps %s to null and keeps the snapshot complete",
    async (_case, override, field) => {
      const snapshot = await fetchBoardWith({
        jobs: [{ ...firstNormalJob, ...override }],
        meta: { total: 1 },
      });

      expect(snapshot.complete).toBe(true);
      expect(snapshot.jobs[0][field]).toBeNull();
    },
  );

  it("decodes escaped HTML content to plain text without script content", async () => {
    const snapshot = await fetchBoardWith(escapedScriptBoard);

    expect(snapshot.jobs[0].description).toBe(
      "Grow enterprise accounts.\n\nApply today.",
    );
  });

  it.each([
    ["missing id", { id: undefined }],
    ["missing title", { title: undefined }],
    [
      "a non-https apply URL",
      {
        absolute_url:
          "http://job-boards.greenhouse.io/greenhouse/jobs/8354007?gh_jid=8354007",
      },
    ],
  ])(
    "skips a job with %s and marks the snapshot incomplete",
    async (_case, override) => {
      const body = {
        jobs: [{ ...firstNormalJob, ...override }, secondNormalJob],
        meta: { total: 2 },
      };

      const snapshot = await fetchBoardWith(body);

      expect(snapshot.complete).toBe(false);
      expect(snapshot.jobs.map((job) => job.externalId)).toEqual(["8234044"]);
    },
  );

  it("marks the snapshot incomplete when the board reports more jobs than it returned", async () => {
    const snapshot = await fetchBoardWith({
      ...normalBoard,
      meta: { total: normalBoard.jobs.length + 1 },
    });

    expect(snapshot.complete).toBe(false);
  });

  it.each([
    ["an object without jobs", { error: "Not found" }],
    ["jobs that is not an array", { jobs: "none", meta: { total: 0 } }],
  ])("returns an incomplete empty snapshot for %s", async (_case, body) => {
    await expect(fetchBoardWith(body)).resolves.toEqual({
      complete: false,
      jobs: [],
    });
  });

  it("rejects a board outside the global region without making a request", async () => {
    const result = fetchBoardWith(normalBoard, buildBoard({ region: "eu" }));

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

    const result = new GreenhouseAdapter().fetchBoard(buildBoard());
    const assertion = expect(result).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(TIME_TO_EXHAUST_RETRIES_MS);

    await assertion;
  });
});
