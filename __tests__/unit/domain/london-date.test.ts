import { describe, expect, it } from "vitest";
import {
  dailyExecutionName,
  londonDate,
} from "../../../lib/domain/london-date";

describe("londonDate", () => {
  it.each([
    [
      "the day before the spring clock change",
      "2026-03-28T05:00:00.000Z",
      "2026-03-28",
    ],
    [
      "just after midnight on the spring clock change day",
      "2026-03-29T00:30:00.000Z",
      "2026-03-29",
    ],
    [
      "05:00 London on the spring clock change day",
      "2026-03-29T04:00:00.000Z",
      "2026-03-29",
    ],
    [
      "the day after the spring clock change",
      "2026-03-30T04:00:00.000Z",
      "2026-03-30",
    ],
    [
      "the day before the autumn clock change",
      "2026-10-24T04:00:00.000Z",
      "2026-10-24",
    ],
    [
      "half past midnight London on the autumn clock change day",
      "2026-10-24T23:30:00.000Z",
      "2026-10-25",
    ],
    [
      "05:00 London on the autumn clock change day",
      "2026-10-25T05:00:00.000Z",
      "2026-10-25",
    ],
    [
      "the day after the autumn clock change",
      "2026-10-26T05:00:00.000Z",
      "2026-10-26",
    ],
  ])("gives the London date for %s", (_description, instant, expected) => {
    expect(londonDate(new Date(instant))).toBe(expected);
  });

  it("already gives the next day in summer just after 23:00 UTC", () => {
    expect(londonDate(new Date("2026-06-30T23:00:01.000Z"))).toBe("2026-07-01");
  });

  it("still gives the same day in winter at 23:30 UTC", () => {
    expect(londonDate(new Date("2026-12-22T23:30:00.000Z"))).toBe("2026-12-22");
  });
});

describe("dailyExecutionName", () => {
  it("names the execution after the run date", () => {
    expect(dailyExecutionName("2026-03-29")).toBe("daily-2026-03-29");
  });
});
