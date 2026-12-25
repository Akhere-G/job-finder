import { describe, expect, it } from "vitest";
import {
  parseTrackerFilter,
  trackerHref,
} from "@/lib/applications/tracker-filter";

describe("tracker filter in the URL", () => {
  it.each([
    "saved",
    "applied",
    "interviewing",
    "withdrew",
    "rejected",
    "hired",
    "dismissed",
  ])("accepts the filter %s", (filter) => {
    expect(parseTrackerFilter(filter)).toBe(filter);
  });

  it.each([undefined, "", "not_applied", "APPLIED", "applied,withdrew"])(
    "treats %j as no filter",
    (value) => {
      expect(parseTrackerFilter(value)).toBeUndefined();
    },
  );

  it("treats a repeated parameter as no filter", () => {
    expect(parseTrackerFilter(["applied", "withdrew"])).toBeUndefined();
  });

  it("builds the page address for each filter", () => {
    expect(trackerHref()).toBe("/applications");
    expect(trackerHref("interviewing")).toBe(
      "/applications?status=interviewing",
    );
    expect(trackerHref("dismissed")).toBe("/applications?status=dismissed");
  });
});
