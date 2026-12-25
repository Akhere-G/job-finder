import { describe, expect, it } from "vitest";
import { selectReasons } from "@/lib/domain/scoring/select-reasons";

describe("selectReasons", () => {
  it("orders by points, keeps one per feature and stops at the maximum", () => {
    expect(
      selectReasons(
        [
          { feature: "location", points: 15, reason: "In London" },
          { feature: "title", points: 30, reason: "Title matches" },
          { feature: "skills", points: 15, reason: "Asks for Go" },
          { feature: "skills", points: 20, reason: "Duplicate skills" },
          { feature: "salary", points: 10, reason: "Salary meets" },
          { feature: "seniority", points: -40 },
          { feature: "recency", points: 3 },
        ],
        3,
      ),
    ).toEqual(["Title matches", "Duplicate skills", "In London"]);
  });
});
