import { describe, expect, it } from "vitest";
import { mergeRoles } from "@/lib/domain/merge-roles";

describe("mergeRoles", () => {
  it("leaves distinct roles in their order", () => {
    const roles = [
      { title: "Data Engineer", yearsExperience: 2 },
      { title: "Backend Engineer" },
    ];

    expect(mergeRoles(roles)).toEqual(roles);
  });

  it("merges titles that match after trimming and lower-casing into the first row's title and position", () => {
    expect(
      mergeRoles([
        { title: "Backend Engineer", yearsExperience: 2 },
        { title: "Data Engineer" },
        { title: "  BACKEND engineer ", yearsExperience: 1 },
      ]),
    ).toEqual([
      { title: "Backend Engineer", yearsExperience: 2 },
      { title: "Data Engineer" },
    ]);
  });

  it("keeps the larger years when merging", () => {
    expect(
      mergeRoles([
        { title: "Dev", yearsExperience: 1 },
        { title: "dev", yearsExperience: 6 },
        { title: "DEV", yearsExperience: 3 },
      ]),
    ).toEqual([{ title: "Dev", yearsExperience: 6 }]);
  });

  it("lets a number of years, even zero, beat a row without years", () => {
    expect(
      mergeRoles([{ title: "Dev" }, { title: "dev", yearsExperience: 0 }]),
    ).toEqual([{ title: "Dev", yearsExperience: 0 }]);
  });
});
