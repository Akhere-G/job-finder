import { describe, expect, it } from "vitest";
import { deriveExperience } from "@/lib/domain/derive-experience";

const TODAY = new Date("2026-12-25T10:00:00.000Z");

describe("deriveExperience", () => {
  it("reports nothing when there is no experience", () => {
    expect(deriveExperience([], ["Frontend Engineer"], TODAY)).toEqual({
      totalMonths: 0,
      totalYears: 0,
      band: null,
      roleYears: [{ role: "Frontend Engineer", years: 0 }],
    });
  });

  it("counts overlapping roles once", () => {
    const derived = deriveExperience(
      [
        {
          title: "Frontend Engineer",
          startMonth: "2020-01",
          endMonth: "2022-12",
        },
        {
          title: "Freelance Developer",
          startMonth: "2022-01",
          endMonth: "2023-12",
        },
      ],
      [],
      TODAY,
    );
    expect(derived.totalMonths).toBe(48);
    expect(derived.totalYears).toBe(4);
    expect(derived.band).toBe("mid");
  });

  it("adds separate periods and counts a current role up to this month", () => {
    const derived = deriveExperience(
      [
        {
          title: "Junior Developer",
          startMonth: "2018-01",
          endMonth: "2018-12",
        },
        { title: "Senior Engineer", startMonth: "2022-01", endMonth: null },
      ],
      [],
      TODAY,
    );
    expect(derived.totalMonths).toBe(12 + 60);
    expect(derived.totalYears).toBe(6);
    expect(derived.band).toBe("senior");
  });

  it("puts under two years in the junior band", () => {
    const derived = deriveExperience(
      [{ title: "Developer", startMonth: "2026-03", endMonth: null }],
      [],
      TODAY,
    );
    expect(derived).toMatchObject({
      totalMonths: 10,
      totalYears: 0,
      band: "junior",
    });
  });

  it("ignores months after this one", () => {
    const derived = deriveExperience(
      [{ title: "Developer", startMonth: "2026-11", endMonth: "2027-06" }],
      [],
      TODAY,
    );
    expect(derived.totalMonths).toBe(2);
  });

  it("counts years per target role from titles that match the role or its family", () => {
    const derived = deriveExperience(
      [
        {
          title: "Frontend Engineer",
          startMonth: "2021-01",
          endMonth: "2023-12",
        },
        { title: "UI Developer", startMonth: "2024-01", endMonth: null },
        { title: "Barista", startMonth: "2015-01", endMonth: "2020-12" },
      ],
      ["Frontend Engineer", "Data Engineer"],
      TODAY,
    );
    expect(derived.roleYears).toEqual([
      { role: "Frontend Engineer", years: 6 },
      { role: "Data Engineer", years: 0 },
    ]);
    expect(derived.totalYears).toBe(12);
  });
});
