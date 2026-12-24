import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateIngestion } from "../../../lib/workflow/evaluate-ingestion";

type Outcome = "refreshed" | "skipped" | "failed" | "lease_lost";

let boardSequence = 0;

function board(outcome: Outcome) {
  boardSequence += 1;
  const suffix = String(boardSequence).padStart(12, "0");
  return {
    boardId: `00000000-0000-4000-8000-${suffix}`,
    outcome,
    jobsUpserted: outcome === "refreshed" ? 12 : 0,
    jobsClosed: 0,
    jobsFiltered: 0,
    jobsDeleted: 0,
  };
}

function boards(outcome: Outcome, count: number) {
  const created = [];
  for (let index = 0; index < count; index += 1) {
    created.push(board(outcome));
  }
  return created;
}

function withoutField(
  result: ReturnType<typeof board>,
  field: "jobsFiltered" | "jobsDeleted",
) {
  const copy: Partial<ReturnType<typeof board>> = { ...result };
  delete copy[field];
  return copy;
}

function evaluate(
  greenhouse: ReturnType<typeof boards>,
  lever: ReturnType<typeof boards>,
  ashby: ReturnType<typeof boards>,
) {
  return evaluateIngestion({ results: [greenhouse, lever, ashby] });
}

describe("evaluateIngestion", () => {
  let errorLog: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    boardSequence = 0;
    errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    errorLog.mockRestore();
  });

  it("reports a major outage and logs it once when half of all boards failed", () => {
    const result = evaluate(
      [...boards("failed", 1), ...boards("refreshed", 1)],
      [...boards("failed", 1), ...boards("refreshed", 1)],
      [],
    );

    expect(result).toEqual({
      majorOutage: true,
      totalBoards: 4,
      failedBoards: 2,
      failedProviders: [],
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(errorLog.mock.calls[0][0]))).toEqual({
      event: "major_outage",
      totalBoards: 4,
      failedBoards: 2,
      failedProviders: [],
    });
  });

  it("reports no outage and logs nothing when fewer than half of the boards failed", () => {
    const result = evaluate(
      [...boards("failed", 1), ...boards("refreshed", 1)],
      boards("refreshed", 1),
      boards("refreshed", 1),
    );

    expect(result).toEqual({
      majorOutage: false,
      totalBoards: 4,
      failedBoards: 1,
      failedProviders: [],
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("reports a major outage when one whole provider failed even though most boards succeeded", () => {
    const result = evaluate(
      boards("refreshed", 10),
      boards("failed", 2),
      boards("refreshed", 10),
    );

    expect(result).toEqual({
      majorOutage: true,
      totalBoards: 22,
      failedBoards: 2,
      failedProviders: ["lever"],
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(errorLog).toHaveBeenCalledTimes(1);
  });

  it("lists every provider whose boards all failed in provider order", () => {
    const result = evaluate(
      boards("failed", 1),
      boards("refreshed", 8),
      boards("failed", 3),
    );

    expect(result.failedProviders).toEqual(["greenhouse", "ashby"]);
  });

  it("does not count skipped or lease_lost boards as failures", () => {
    const result = evaluate(
      [...boards("skipped", 2), ...boards("lease_lost", 2)],
      [...boards("failed", 1), ...boards("refreshed", 3)],
      boards("skipped", 1),
    );

    expect(result).toEqual({
      majorOutage: false,
      totalBoards: 9,
      failedBoards: 1,
      failedProviders: [],
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("does not treat a provider with no boards as a failed provider", () => {
    const result = evaluate([], boards("refreshed", 2), boards("refreshed", 2));

    expect(result.failedProviders).toEqual([]);
    expect(result.majorOutage).toBe(false);
  });

  it("reports no outage when there are no boards at all", () => {
    const result = evaluate([], [], []);

    expect(result).toEqual({
      majorOutage: false,
      totalBoards: 0,
      failedBoards: 0,
      failedProviders: [],
      jobsFiltered: 0,
      jobsDeleted: 0,
    });
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("totals the filtered and deleted jobs across every provider", () => {
    const result = evaluate(
      [{ ...board("refreshed"), jobsFiltered: 4, jobsDeleted: 1 }],
      [{ ...board("refreshed"), jobsFiltered: 2, jobsDeleted: 0 }],
      [
        { ...board("refreshed"), jobsFiltered: 1, jobsDeleted: 3 },
        board("failed"),
      ],
    );

    expect(result).toMatchObject({ jobsFiltered: 7, jobsDeleted: 4 });
  });

  it.each([
    [
      "a board result without jobsFiltered",
      { results: [[withoutField(board("refreshed"), "jobsFiltered")], [], []] },
    ],
    [
      "a board result without jobsDeleted",
      { results: [[withoutField(board("refreshed"), "jobsDeleted")], [], []] },
    ],
    [
      "an unknown outcome",
      { results: [[{ ...board("failed"), outcome: "boom" }], [], []] },
    ],
    ["only two provider arrays", { results: [[], []] }],
    [
      "a board id that is not a UUID",
      { results: [[{ ...board("failed"), boardId: "board-1" }], [], []] },
    ],
    ["no results", {}],
  ])("rejects input with %s", (_name, input) => {
    expect(() => evaluateIngestion(input)).toThrow();
  });
});
