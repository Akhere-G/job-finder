import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { searchRuns } from "../../../db/search-run-schema";
import { summariseDailyRun } from "../../../lib/workflow/summarise-daily-run";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import { createSavedSearch, insertRun } from "../db/search-run-fixtures";

const NOW = new Date("2026-12-22T06:30:00.000Z");
const RUN_DATE = "2026-12-22";
const PREVIOUS_RUN_DATE = "2026-12-21";

type RunStatus = typeof searchRuns.$inferInsert.status;
type RunTrigger = typeof searchRuns.$inferInsert.trigger;

const INGESTION = {
  majorOutage: true,
  totalBoards: 10,
  failedBoards: 6,
  failedProviders: ["lever"],
  jobsFiltered: 0,
  jobsDeleted: 0,
};

let keySequence = 0;

function deps() {
  return { db: testDb, now: () => NOW };
}

async function insertScheduledRuns(
  savedSearchId: string,
  count: number,
  status: RunStatus,
  runDate: string,
  trigger: RunTrigger = "scheduled",
) {
  for (let index = 0; index < count; index += 1) {
    keySequence += 1;
    await insertRun(savedSearchId, {
      trigger,
      status,
      runDate,
      idempotencyKey: `${trigger}:${savedSearchId}:${runDate}:${keySequence}`,
    });
  }
}

describe("summariseDailyRun", () => {
  let infoLog: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    keySequence = 0;
    infoLog = vi.spyOn(console, "info").mockImplementation(() => undefined);
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterEach(() => {
    infoLog.mockRestore();
  });
  afterAll(endConnection);

  it("counts the scheduled runs of the run date by status and ignores other dates and triggers", async () => {
    const savedSearch = await createSavedSearch();
    await insertScheduledRuns(savedSearch.id, 2, "complete", RUN_DATE);
    await insertScheduledRuns(savedSearch.id, 1, "failed", RUN_DATE);
    await insertScheduledRuns(savedSearch.id, 1, "superseded", RUN_DATE);
    await insertScheduledRuns(savedSearch.id, 1, "pending", RUN_DATE);
    await insertScheduledRuns(savedSearch.id, 2, "running", RUN_DATE);
    await insertScheduledRuns(savedSearch.id, 3, "complete", PREVIOUS_RUN_DATE);
    await insertScheduledRuns(
      savedSearch.id,
      2,
      "failed",
      RUN_DATE,
      "on_demand",
    );

    const result = await summariseDailyRun(deps(), { runDate: RUN_DATE });

    expect(result).toEqual({
      runDate: RUN_DATE,
      searches: {
        complete: 2,
        failed: 1,
        superseded: 1,
        pending: 1,
        running: 2,
      },
    });
  });

  it("reports zero for every status when no scheduled run exists for the date", async () => {
    const result = await summariseDailyRun(deps(), { runDate: RUN_DATE });

    expect(result).toEqual({
      runDate: RUN_DATE,
      searches: {
        complete: 0,
        failed: 0,
        superseded: 0,
        pending: 0,
        running: 0,
      },
    });
  });

  it("passes the ingestion evaluation through unchanged", async () => {
    const result = await summariseDailyRun(deps(), {
      runDate: RUN_DATE,
      ingestion: INGESTION,
    });

    expect(result.ingestion).toEqual(INGESTION);
  });

  it("logs the summary once as a daily_run_summary event", async () => {
    const savedSearch = await createSavedSearch();
    await insertScheduledRuns(savedSearch.id, 1, "complete", RUN_DATE);

    const result = await summariseDailyRun(deps(), {
      runDate: RUN_DATE,
      ingestion: INGESTION,
    });

    expect(infoLog).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(infoLog.mock.calls[0][0]))).toEqual({
      event: "daily_run_summary",
      ...result,
    });
  });

  it.each([
    ["a missing run date", {}],
    ["a date that does not exist", { runDate: "2026-13-01" }],
    ["a date with a time", { runDate: "2026-12-22T05:00:00Z" }],
  ])("rejects input with %s", async (_name, input) => {
    await expect(summariseDailyRun(deps(), input)).rejects.toThrow();
  });
});
