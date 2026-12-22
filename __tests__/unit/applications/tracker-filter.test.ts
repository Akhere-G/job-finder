import { describe, expect, it } from "vitest";
import {
  parseTrackerStatus,
  trackerHref,
} from "@/lib/applications/tracker-filter";

describe("tracker status filter in the URL", () => {
  it.each(["not_applied", "applied", "user_withdrew", "company_rejected"])(
    "accepts the status %s",
    (status) => {
      expect(parseTrackerStatus(status)).toBe(status);
    },
  );

  it.each([undefined, "", "saved", "APPLIED", "applied,user_withdrew"])(
    "treats %j as no filter",
    (value) => {
      expect(parseTrackerStatus(value)).toBeUndefined();
    },
  );

  it("treats a repeated parameter as no filter", () => {
    expect(parseTrackerStatus(["applied", "user_withdrew"])).toBeUndefined();
  });

  it("builds the page address for each filter", () => {
    expect(trackerHref()).toBe("/applications");
    expect(trackerHref("applied")).toBe("/applications?status=applied");
    expect(trackerHref("company_rejected")).toBe(
      "/applications?status=company_rejected",
    );
  });
});
