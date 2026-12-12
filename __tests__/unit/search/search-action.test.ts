// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { runSearch } = vi.hoisted(() => ({ runSearch: vi.fn() }));

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/search/search-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/search/search-service")>()),
  runSearch,
}));

const BODY_CAP = 8_192;
const VALID_CRITERIA = {
  roles: ["Backend Engineer"],
  location: "london",
  workMode: "remote",
};
const SUCCESS = {
  data: { results: [] },
  meta: {
    resultCount: 0,
    boardsChecked: 2,
    partialCoverage: true,
    oldestCheckAt: "2026-12-05T11:00:00.000Z",
  },
};

async function search(input: unknown) {
  const { searchJobsAction } = await import("@/app/actions/search");
  return searchJobsAction(input);
}

async function expectActionError(input: unknown, code: string) {
  const result = await search(input);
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
      expect.anything(),
    );
  });

  it("applies the explicit limit from validated criteria", async () => {
    await search({ ...VALID_CRITERIA, limit: 10 });

    expect(runSearch).toHaveBeenCalledWith(
      expect.anything(),
      { ...VALID_CRITERIA, limit: 10 },
      expect.anything(),
    );
  });

  it("rejects structured criteria whose JSON exceeds 8,192 UTF-8 bytes", async () => {
    const input = { ...VALID_CRITERIA, skills: ["é".repeat(BODY_CAP / 2)] };
    const json = JSON.stringify(input);
    expect(json.length).toBeLessThan(BODY_CAP);
    expect(Buffer.byteLength(json, "utf8")).toBeGreaterThan(BODY_CAP);

    await expectActionError(input, "BODY_TOO_LARGE");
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
