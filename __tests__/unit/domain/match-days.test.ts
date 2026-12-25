import { describe, expect, it } from "vitest";
import {
  describeMatchingProfile,
  matchDayCountLabel,
  matchDayHeading,
} from "@/lib/domain/match-days";

const TODAY = "2026-12-25";

describe("matchDayHeading", () => {
  it("names today, yesterday and the rest of the week", () => {
    expect(matchDayHeading("2026-12-25", TODAY)).toEqual({
      title: "Today",
      date: "Fri 25 Dec",
    });
    expect(matchDayHeading("2026-12-24", TODAY)).toEqual({
      title: "Yesterday",
      date: "Thu 24 Dec",
    });
    expect(matchDayHeading("2026-12-22", TODAY)).toEqual({
      title: "Tuesday",
      date: "22 Dec",
    });
  });

  it("uses the date alone a week or more back", () => {
    expect(matchDayHeading("2026-12-18", TODAY)).toEqual({
      title: "Fri 18 Dec",
      date: null,
    });
  });
});

describe("matchDayCountLabel", () => {
  it("counts today's jobs as new and earlier ones as jobs", () => {
    expect(matchDayCountLabel(6, true)).toBe("6 new");
    expect(matchDayCountLabel(1, false)).toBe("1 job");
    expect(matchDayCountLabel(4, false)).toBe("4 jobs");
  });
});

describe("describeMatchingProfile", () => {
  it("summarises roles, pay and place", () => {
    expect(
      describeMatchingProfile({
        targetRoles: ["Frontend Engineer", "React Developer"],
        minimumPay: 50000,
        payPeriod: "year",
        homeTownName: "Reading",
        maxDistanceMiles: 50,
        workModes: ["hybrid", "remote"],
      }),
    ).toBe(
      "Frontend Engineer, React Developer · £50,000+ a year · within 50 miles of Reading · hybrid or remote",
    );
  });

  it("leaves out what the Profile does not say", () => {
    expect(
      describeMatchingProfile({
        targetRoles: ["Data Engineer"],
        minimumPay: 450,
        payPeriod: "day",
        homeTownName: "Leeds",
        maxDistanceMiles: null,
        workModes: [],
      }),
    ).toBe("Data Engineer · £450+ a day · anywhere in the UK");
  });
});
