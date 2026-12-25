import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { matchRuns } from "../../../db/daily-match-schema";
import { summariseDailyRun } from "../../../lib/workflow/summarise-daily-run";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const NOW = new Date("2026-12-22T06:30:00.000Z");
const RUN_DATE = "2026-12-22";
const PREVIOUS_RUN_DATE = "2026-12-21";

type RunStatus = typeof matchRuns.$inferInsert.status;

const INGESTION = {
  majorOutage: true,
  totalBoards: 10,
  failedBoards: 6,
  failedProviders: ["lever"],
  jobsFiltered: 0,
  jobsDeleted: 0,
};

const accounts = accountFactories(testDb);

function deps() {
  return { db: testDb, now: () => NOW };
}

async function insertMatchRuns(
  count: number,
  status: RunStatus,
  runDate: string,
) {
  for (let index = 0; index < count; index += 1) {
    const user = await accounts.users.create();
    await testDb.insert(matchRuns).values({
      userId: user.id,
      runDate,
      status,
      profileVersion: 1,
      requestedAt: NOW,
    });
  }
}

describe("summariseDailyRun", () => {
  let infoLog: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    infoLog = vi.spyOn(console, "info").mockImplementation(() => undefined);
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterEach(() => {
    infoLog.mockRestore();
  });
  afterAll(endConnection);

  it("counts the daily match runs of the run date by status and ignores other dates", async () => {
    await insertMatchRuns(2, "complete", RUN_DATE);
    await insertMatchRuns(1, "failed", RUN_DATE);
    await insertMatchRuns(1, "pending", RUN_DATE);
    await insertMatchRuns(2, "running", RUN_DATE);
    await insertMatchRuns(3, "complete", PREVIOUS_RUN_DATE);

    const result = await summariseDailyRun(deps(), { runDate: RUN_DATE });

    expect(result).toEqual({
      runDate: RUN_DATE,
      matches: { complete: 2, failed: 1, pending: 1, running: 2 },
    });
  });

  it("reports zero for every status when no match ran on the date", async () => {
    const result = await summariseDailyRun(deps(), { runDate: RUN_DATE });

    expect(result).toEqual({
      runDate: RUN_DATE,
      matches: { complete: 0, failed: 0, pending: 0, running: 0 },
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
    await insertMatchRuns(1, "complete", RUN_DATE);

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
