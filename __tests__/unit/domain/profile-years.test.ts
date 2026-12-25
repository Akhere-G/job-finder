import { describe, expect, it } from "vitest";
import { roleYears, totalYears } from "@/lib/domain/profile-years";

const NOW = new Date("2026-12-25T09:00:00Z");

function experience(
  title: string,
  startMonth: string,
  endMonth: string | null,
) {
  return { title, startMonth, endMonth, isCurrent: endMonth === null };
}

describe("profile years", () => {
  it("counts overlapping experience once", () => {
    const experiences = [
      experience("Frontend Engineer", "2020-01-01", "2022-12-01"),
      experience("Frontend Developer", "2022-01-01", "2023-12-01"),
    ];

    expect(totalYears(experiences, NOW)).toBe(4);
  });

  it("runs current experience up to now", () => {
    expect(
      totalYears([experience("Backend Engineer", "2023-01-01", null)], NOW),
    ).toBe(3);
  });

  it("counts only experience whose title matches the role or its family", () => {
    const experiences = [
      experience("Frontend Engineer", "2016-01-01", "2019-12-01"),
      experience("Barista", "2010-01-01", "2015-12-01"),
      experience("UI Developer", "2020-01-01", "2020-12-01"),
    ];

    expect(roleYears(experiences, "Frontend Engineer", NOW)).toBe(5);
  });

  it("is zero with no matching experience", () => {
    expect(roleYears([], "Data Engineer", NOW)).toBe(0);
  });
});
