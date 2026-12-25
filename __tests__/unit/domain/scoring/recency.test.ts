import { describe, expect, it } from "vitest";
import { RULES_V2_WEIGHTS } from "@/lib/config/parse-config";
import { recency } from "@/lib/domain/scoring/recency";

const NOW = new Date("2026-12-24T09:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

describe("recency", () => {
  it("rewards a job posted in the last week and says so", () => {
    expect(
      recency(
        { postedAt: daysAgo(3), firstSeenAt: daysAgo(3) },
        NOW,
        RULES_V2_WEIGHTS,
      ),
    ).toEqual({
      feature: "recency",
      points: RULES_V2_WEIGHTS.recentWeek,
      reason: "Posted in the last week",
    });
  });

  it("says found rather than posted when only the first sighting is known", () => {
    expect(
      recency(
        { postedAt: null, firstSeenAt: daysAgo(3) },
        NOW,
        RULES_V2_WEIGHTS,
      )?.reason,
    ).toBe("Found in the last week");
  });

  it("gives a little for this month, nothing for older, and treats a future date as today", () => {
    const month = recency(
      { postedAt: daysAgo(20), firstSeenAt: daysAgo(20) },
      NOW,
      RULES_V2_WEIGHTS,
    );
    expect(month).toEqual({
      feature: "recency",
      points: RULES_V2_WEIGHTS.recentMonth,
    });
    expect(
      recency(
        { postedAt: daysAgo(60), firstSeenAt: daysAgo(60) },
        NOW,
        RULES_V2_WEIGHTS,
      ),
    ).toBe(undefined);
    expect(
      recency(
        { postedAt: daysAgo(-5), firstSeenAt: daysAgo(1) },
        NOW,
        RULES_V2_WEIGHTS,
      )?.points,
    ).toBe(RULES_V2_WEIGHTS.recentWeek);
  });
});
