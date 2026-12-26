import { describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  criteriaToSearchValues,
  defaultSearchValues,
  parseSearchValues,
  readSearchValues,
  searchHref,
  type SearchValues,
} from "@/lib/search/search-query";

function values(overrides: Partial<SearchValues>): SearchValues {
  return { ...defaultSearchValues, ...overrides };
}

function query(href: string) {
  return new URL(href, "https://buzzscout.test").searchParams;
}

describe("defaultSearchValues", () => {
  it("starts with no roles, no years and no level", () => {
    expect(defaultSearchValues.roles).toEqual([]);
    expect(defaultSearchValues).not.toHaveProperty("yearsExperience");
    expect(defaultSearchValues).not.toHaveProperty("seniority");
  });
});

describe("readSearchValues", () => {
  it("reads repeated roles as titles", () => {
    const read = readSearchValues(
      new URLSearchParams("roles=Backend+Engineer&roles=Data+Engineer"),
    );

    expect(read.roles).toEqual(["Backend Engineer", "Data Engineer"]);
  });

  it("drops years and level from links made before they were removed", () => {
    const read = readSearchValues(
      new URLSearchParams(
        "roles=Dev&roleYears=2&yearsExperience=9&seniority=senior",
      ),
    );

    expect(read.roles).toEqual(["Dev"]);
    expect(parseSearchValues(read).data).toEqual(
      searchCriteriaSchema.parse({
        roles: [{ title: "Dev" }],
        location: "uk",
        workMode: "unspecified",
      }),
    );
  });
});

describe("parseSearchValues", () => {
  it("ignores blank titles", () => {
    const result = parseSearchValues(
      values({ roles: ["Backend Engineer", "", "  ", "Data Engineer"] }),
    );

    expect(result.data?.roles).toEqual([
      { title: "Backend Engineer" },
      { title: "Data Engineer" },
    ]);
  });

  it("requires at least one role", () => {
    const result = parseSearchValues(values({ roles: [] }));

    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["roles"],
        message: "Enter at least one role.",
      }),
    ]);
  });

  it("merges duplicate roles case-insensitively, keeping the first spelling", () => {
    const result = parseSearchValues(
      values({
        roles: ["Backend Engineer", "Data Engineer", "backend engineer"],
      }),
    );

    expect(result.data?.roles).toEqual([
      { title: "Backend Engineer" },
      { title: "Data Engineer" },
    ]);
  });

  it("counts the roles sent, before merging, against the five-role limit", () => {
    const roles = (count: number) => Array.from({ length: count }, () => "Dev");

    expect(parseSearchValues(values({ roles: roles(5) })).data?.roles).toEqual([
      { title: "Dev" },
    ]);
    expect(
      parseSearchValues(values({ roles: roles(6) })).error?.issues,
    ).toEqual([
      expect.objectContaining({
        path: ["roles"],
        message: "Enter up to 5 roles.",
      }),
    ]);
  });
});

describe("searchHref", () => {
  it("writes each role and never years or a level", () => {
    const href = searchHref(
      "/search",
      searchCriteriaSchema.parse({
        roles: [{ title: "Backend Engineer" }, { title: "Data Engineer" }],
        location: "london",
        workMode: "hybrid",
      }),
    );

    expect(query(href).getAll("roles")).toEqual([
      "Backend Engineer",
      "Data Engineer",
    ]);
    expect(query(href).has("roleYears")).toBe(false);
    expect(query(href).has("yearsExperience")).toBe(false);
    expect(query(href).has("seniority")).toBe(false);
  });

  it("round-trips through the URL", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }, { title: "Data Engineer" }],
      location: "london",
      workMode: "hybrid",
      skills: ["typescript"],
    });

    expect(
      parseSearchValues(
        readSearchValues(query(searchHref("/search", criteria))),
      ),
    ).toEqual({ success: true, data: criteria });
  });
});

describe("criteriaToSearchValues", () => {
  it("turns criteria into form values that parse back to the same criteria", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }, { title: "Data Engineer" }],
      location: "london",
      workMode: "hybrid",
      minSalary: 60000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
      skills: ["typescript"],
    });

    const formValues = criteriaToSearchValues(criteria);

    expect(formValues).toMatchObject({
      roles: ["Backend Engineer", "Data Engineer"],
      minSalary: "60000",
      skills: ["typescript"],
    });
    expect(parseSearchValues(formValues)).toEqual({
      success: true,
      data: criteria,
    });
  });
});
