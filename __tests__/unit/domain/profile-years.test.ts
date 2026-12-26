import { describe, expect, it } from "vitest";
import { totalYears, yearsForRole } from "@/lib/domain/profile-years";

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

    expect(yearsForRole(experiences, "Frontend Engineer", NOW)).toEqual({
      years: 5,
      roleNeverHeld: false,
    });
  });

  it("falls back to total years for a role never held", () => {
    const experiences = [
      experience("Backend Engineer", "2018-01-01", "2023-12-01"),
    ];

    expect(yearsForRole(experiences, "Engineering Manager", NOW)).toEqual({
      years: 6,
      roleNeverHeld: true,
    });
  });

  it("uses total years when no role matched the job", () => {
    const experiences = [
      experience("Backend Engineer", "2018-01-01", "2023-12-01"),
    ];

    expect(yearsForRole(experiences, null, NOW)).toEqual({
      years: 6,
      roleNeverHeld: false,
    });
  });

  it("is zero, and no gap, with no experience at all", () => {
    expect(yearsForRole([], "Data Engineer", NOW)).toEqual({
      years: 0,
      roleNeverHeld: false,
    });
  });
});
