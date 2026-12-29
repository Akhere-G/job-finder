// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEARCH_MAX_PAGES } from "@/lib/config/parse-config";

const { runSearch } = vi.hoisted(() => ({ runSearch: vi.fn() }));

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/search/search-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/search/search-service")>()),
  runSearch,
}));

const VALID_CRITERIA = {
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "remote",
};
const SUCCESS = {
  data: { results: [] },
  meta: {
    resultCount: 0,
    totalCount: 0,
    page: 1,
    pageCount: 1,
    sort: "best",
    hiddenCount: 0,
    tooFarCount: 0,
    avoidedSectorCount: 0,
    personalised: false,
    boardsChecked: 2,
    employerCount: 2,
    partialCoverage: true,
    oldestCheckAt: "2026-12-05T11:00:00.000Z",
  },
};

async function search(input: unknown, view?: unknown, profile = null) {
  const { searchJobsAction } = await import("@/app/actions/search");
  return view === undefined
    ? searchJobsAction(input)
    : searchJobsAction(input, view, profile);
}

async function expectActionError(input: unknown, code: string, view?: unknown) {
  const result = await search(input, view);
  expect(result).toMatchObject({
    ok: false,
    requestId: expect.stringMatching(/\S/),
    error: { code, message: expect.stringMatching(/\S/) },
  });
  if (result.ok) throw new Error("Expected a search failure");
  return result.error;
}

describe("searchJobsAction", () => {
  beforeEach(() => {
    runSearch.mockReset();
    runSearch.mockResolvedValue(SUCCESS);
  });

  it("validates criteria and returns the search data, coverage and request ID", async () => {
    const result = await search(VALID_CRITERIA);

    expect(result).toEqual({
      ok: true,
      data: SUCCESS.data,
      meta: { ...SUCCESS.meta, requestId: expect.stringMatching(/\S/) },
    });
    expect(runSearch).toHaveBeenCalledWith(
      expect.anything(),
      { ...VALID_CRITERIA, limit: 20 },
      { sort: "best", page: 1, showAll: false },
      expect.objectContaining({ profile: null }),
    );
  });

  it("passes a valid sort and page to the search", async () => {
    await search(VALID_CRITERIA, { sort: "closest", page: 3, showAll: true });

    expect(runSearch).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      { sort: "closest", page: 3, showAll: true },
      expect.anything(),
    );
  });

  it("returns a field error for a page beyond the last one", async () => {
    const error = await expectActionError(VALID_CRITERIA, "INVALID_FIELD", {
      sort: "best",
      page: SEARCH_MAX_PAGES + 1,
      showAll: false,
    });

    expect(error.details).toEqual([
      { field: "view.page", message: expect.stringMatching(/\S/) },
    ]);
    expect(runSearch).not.toHaveBeenCalled();
  });

  it("returns field errors for invalid salary criteria", async () => {
    const error = await expectActionError(
      { ...VALID_CRITERIA, minSalary: 50_000 },
      "INVALID_FIELD",
    );

    expect(error.details).toEqual(
      expect.arrayContaining([
        { field: "salaryPeriod", message: "Choose a salary period" },
        { field: "salaryCurrency", message: "Choose a salary currency" },
      ]),
    );
    expect(runSearch).not.toHaveBeenCalled();
  });

  it("rejects unrecognised fields without echoing their names or values", async () => {
    const error = await expectActionError(
      { ...VALID_CRITERIA, privateField: "private input value" },
      "INVALID_FIELD",
    );

    expect(JSON.stringify(error)).not.toContain("privateField");
    expect(JSON.stringify(error)).not.toContain("private input value");
    expect(runSearch).not.toHaveBeenCalled();
  });

  it("rejects a JSON string because the action expects structured criteria", async () => {
    await expectActionError(JSON.stringify(VALID_CRITERIA), "INVALID_FIELD");

    expect(runSearch).not.toHaveBeenCalled();
  });

  it("maps a database failure to a public action error", async () => {
    const { SearchDatabaseUnavailableError } =
      await import("@/lib/search/search-service");
    const error = new SearchDatabaseUnavailableError();
    error.message = "Private failure at internal.example";
    runSearch.mockRejectedValueOnce(error);

    const result = await expectActionError(
      VALID_CRITERIA,
      "DATABASE_UNAVAILABLE",
    );

    expect(JSON.stringify(result)).not.toContain("internal.example");
  });
});
