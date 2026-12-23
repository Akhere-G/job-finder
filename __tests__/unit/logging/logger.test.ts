import { describe, expect, it } from "vitest";
import {
  createLogger,
  parseLogContext,
  type LogLevel,
  type LogRecord,
} from "@/lib/logging/logger";

const RUN_DATE = "2026-12-23";
const EXECUTION_ARN =
  "arn:aws:states:eu-west-2:123456789012:execution:buzzscout-production-daily:daily-2026-12-23";
const MAX_LOG_VALUE_LENGTH = 200;

function capture() {
  const records: { level: LogLevel; record: LogRecord }[] = [];
  const sink = (level: LogLevel, record: LogRecord) => {
    records.push({ level, record });
  };
  return { records, sink };
}

describe("createLogger", () => {
  it("writes the level, the event and the allowed details", () => {
    const { records, sink } = capture();

    createLogger(sink).info("board_refreshed", {
      boardId: "board-1",
      outcome: "refreshed",
    });

    expect(records).toEqual([
      {
        level: "info",
        record: {
          level: "info",
          event: "board_refreshed",
          boardId: "board-1",
          outcome: "refreshed",
        },
      },
    ]);
  });

  it("writes errors at the error level", () => {
    const { records, sink } = capture();

    createLogger(sink).error("matching_run_failed", {
      errorClass: "TypeError",
    });

    expect(records[0].level).toBe("error");
    expect(records[0].record.errorClass).toBe("TypeError");
  });

  it("adds the run date and execution id to every record", () => {
    const { records, sink } = capture();
    const logger = createLogger(sink, {
      runDate: RUN_DATE,
      executionId: EXECUTION_ARN,
    });

    logger.info("one");
    logger.error("two", { searchRunId: "run-1" });

    for (const { record } of records) {
      expect(record.runDate).toBe(RUN_DATE);
      expect(record.executionId).toBe(EXECUTION_ARN);
    }
  });

  it("drops details that are not on the allow list so personal data cannot be logged by mistake", () => {
    const { records, sink } = capture();

    createLogger(sink).info("search_saved", {
      searchRunId: "run-1",
      email: "person@example.com",
      criteria: "Senior engineer London",
      summary: "ten years of React",
      description: "job text",
      embedding: "0.12,0.98",
      token: "abc123",
    });

    expect(records[0].record).toEqual({
      level: "info",
      event: "search_saved",
      searchRunId: "run-1",
    });
  });

  it("redacts email addresses, links and bearer tokens inside allowed values", () => {
    const { records, sink } = capture();

    createLogger(sink).error("matching_run_failed", {
      errorClass:
        "failed for person@example.com via https://example.com/reset?token=abc and Bearer abc.def-123",
    });

    const value = String(records[0].record.errorClass);
    expect(value).not.toContain("person@example.com");
    expect(value).not.toContain("https://example.com");
    expect(value).not.toContain("abc.def-123");
    expect(value).toContain("[redacted]");
  });

  it("keeps an execution ARN and a UUID intact", () => {
    const { records, sink } = capture();

    createLogger(sink).info("matching_run_finished", {
      searchRunId: "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51",
      executionId: EXECUTION_ARN,
    });

    expect(records[0].record.searchRunId).toBe(
      "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51",
    );
    expect(records[0].record.executionId).toBe(EXECUTION_ARN);
  });

  it("truncates long values", () => {
    const { records, sink } = capture();

    createLogger(sink).info("matching_run_finished", {
      errorClass: "x".repeat(MAX_LOG_VALUE_LENGTH * 3),
    });

    expect(String(records[0].record.errorClass).length).toBeLessThanOrEqual(
      MAX_LOG_VALUE_LENGTH,
    );
  });

  it("drops values that are not strings, finite numbers or booleans", () => {
    const { records, sink } = capture();
    const details: Record<string, unknown> = {
      boardId: { nested: "object" },
      status: ["a", "b"],
      embedded: Number.NaN,
      skipped: Number.POSITIVE_INFINITY,
      failed: true,
      refreshed: 4,
    };

    createLogger(sink).info("ingestion_completed", details);

    expect(records[0].record).toEqual({
      level: "info",
      event: "ingestion_completed",
      failed: true,
      refreshed: 4,
    });
  });

  it("lets a detail override nothing in the context", () => {
    const { records, sink } = capture();

    createLogger(sink, { runDate: RUN_DATE }).info("one", {
      runDate: "1999-01-01",
    });

    expect(records[0].record.runDate).toBe(RUN_DATE);
  });
});

describe("parseLogContext", () => {
  it("reads the run date and execution id from an event", () => {
    expect(
      parseLogContext({ runDate: RUN_DATE, executionId: EXECUTION_ARN }),
    ).toEqual({ runDate: RUN_DATE, executionId: EXECUTION_ARN });
  });

  it("accepts the short execution name Step Functions gives a daily run", () => {
    expect(
      parseLogContext({ executionId: "daily-2026-12-23" }).executionId,
    ).toBe("daily-2026-12-23");
  });

  it("ignores everything else in the event", () => {
    const context = parseLogContext({
      runDate: RUN_DATE,
      email: "person@example.com",
      savedSearchIds: ["a", "b"],
    });

    expect(context).toEqual({ runDate: RUN_DATE });
  });

  it.each([
    ["a date that is not a calendar date", { runDate: "2026-13-45" }],
    [
      "a date with text around it",
      { runDate: "2026-12-23 person@example.com" },
    ],
    ["an execution id with spaces", { executionId: "daily run" }],
    [
      "an execution id that is an email address",
      { executionId: "person@example.com" },
    ],
    ["an execution id that is too long", { executionId: "a".repeat(300) }],
    ["a number", { runDate: 20261223, executionId: 7 }],
  ])("drops %s", (_name, event) => {
    expect(parseLogContext(event)).toEqual({});
  });

  it.each([null, undefined, "daily", 42, ["a"]])(
    "returns an empty context for %j",
    (event) => {
      expect(parseLogContext(event)).toEqual({});
    },
  );
});
