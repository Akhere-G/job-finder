import { describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { refineFields, refineTarget } from "@/lib/search/refine-results";
import { resultsHref } from "@/lib/search/result-view";
import {
  defaultSearchValues,
  parseSearchValues,
} from "@/lib/search/search-query";

const criteria = searchCriteriaSchema.parse({
  roles: [
    { title: "Backend Engineer", yearsExperience: 4 },
    { title: "Platform Engineer" },
  ],
  location: "london",
  workMode: "hybrid",
  skills: ["typescript"],
});

function submitted(
  view: Parameters<typeof refineFields>[1],
  visible: Record<string, string>,
) {
  const params = new URLSearchParams([
    ...refineFields(criteria, view),
    ["location", criteria.location],
    ["workMode", criteria.workMode],
  ]);
  for (const [name, value] of Object.entries(visible)) params.set(name, value);
  return params;
}

describe("refine results", () => {
  it.each([
    ["a new location", { location: "bristol" }],
    ["a work mode", { workMode: "remote" }],
    ["a level", { seniority: "senior" }],
    [
      "a salary with its period and currency",
      { minSalary: "450", salaryPeriod: "day", salaryCurrency: "EUR" },
    ],
  ])("goes to the same results as the search form for %s", (_, visible) => {
    const view = { sort: "salary" as const, page: 3 };
    const fromSearchForm = parseSearchValues({
      ...defaultSearchValues,
      roles: [
        { title: "Backend Engineer", years: "4" },
        { title: "Platform Engineer", years: "" },
      ],
      location: criteria.location,
      workMode: criteria.workMode,
      skills: ["typescript"],
      ...visible,
    });
    if (!fromSearchForm.success) throw new Error("Invalid search form values");

    const target = refineTarget(submitted(view, visible), view);

    expect(target).toEqual({
      success: true,
      href: resultsHref(fromSearchForm.data, { sort: "salary", page: 1 }),
    });
    expect(target.success && target.href).not.toContain("page=");
  });

  it("keeps the hidden criteria and the sort but never the page", () => {
    expect(refineFields(criteria, { sort: "newest", page: 2 })).toEqual([
      ["roles", "Backend Engineer"],
      ["roleYears", "4"],
      ["roles", "Platform Engineer"],
      ["roleYears", ""],
      ["skills", "typescript"],
      ["sort", "newest"],
    ]);
    expect(
      refineFields(criteria, { sort: "best", page: 2 }),
    ).not.toContainEqual(["sort", "best"]);
  });

  it("leaves role years out when no role has years", () => {
    const noYears = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }],
      location: "london",
      workMode: "hybrid",
    });

    expect(refineFields(noYears, { sort: "best", page: 1 })).toEqual([
      ["roles", "Backend Engineer"],
    ]);
  });

  it("returns the field errors instead of a destination for invalid values", () => {
    const target = refineTarget(
      submitted({ sort: "best", page: 1 }, { minSalary: "lots" }),
      { sort: "best", page: 1 },
    );

    expect(target.success).toBe(false);
    expect(!target.success && target.errors.minSalary).toBeTruthy();
  });
});
