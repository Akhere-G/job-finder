import { describe, expect, it } from "vitest";
import { matchCompanyValues } from "@/lib/domain/company-value-preferences";

describe("matchCompanyValues", () => {
  it("finds chosen values in the company's values and benefits lines", () => {
    const matched = matchCompanyValues(
      ["learning", "work_life_balance", "sustainability"],
      [
        "£2,000 annual learning budget",
        "We care about work-life balance",
        "Private health insurance",
      ],
    );

    expect(matched).toEqual(["learning", "work_life_balance"]);
  });

  it("matches whole words only", () => {
    expect(matchCompanyValues(["innovation"], ["Renovations team"])).toEqual(
      [],
    );
  });

  it("matches nothing when no value was chosen or no lines exist", () => {
    expect(matchCompanyValues([], ["Learning budget"])).toEqual([]);
    expect(matchCompanyValues(["learning"], [])).toEqual([]);
  });
});
