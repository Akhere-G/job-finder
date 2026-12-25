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
  it("starts with one empty role row and no top-level years", () => {
    expect(defaultSearchValues.roles).toEqual([{ title: "", years: "" }]);
    expect(defaultSearchValues).not.toHaveProperty("yearsExperience");
  });
});

describe("readSearchValues", () => {
  it("pairs repeated roles with repeated role years by position", () => {
    const read = readSearchValues(
      new URLSearchParams(
        "roles=Backend+Engineer&roleYears=5&roles=Data+Engineer&roleYears=",
      ),
    );

    expect(read.roles).toEqual([
      { title: "Backend Engineer", years: "5" },
      { title: "Data Engineer", years: "" },
    ]);
    expect(read).not.toHaveProperty("yearsExperience");
  });

  it("reads missing role years as blank", () => {
    const read = readSearchValues({
      roles: ["Backend Engineer", "Data Engineer"],
      roleYears: "3",
    });

    expect(read.roles).toEqual([
      { title: "Backend Engineer", years: "3" },
      { title: "Data Engineer", years: "" },
    ]);
  });

  it("copies a legacy years of experience to every role", () => {
    const read = readSearchValues(
      new URLSearchParams(
        "roles=Backend+Engineer&roles=Data+Engineer&yearsExperience=3",
      ),
    );

    expect(read.roles).toEqual([
      { title: "Backend Engineer", years: "3" },
      { title: "Data Engineer", years: "3" },
    ]);
  });

  it("ignores the legacy years when role years are present", () => {
    const read = readSearchValues(
      new URLSearchParams("roles=Dev&roleYears=2&yearsExperience=9"),
    );

    expect(read.roles).toEqual([{ title: "Dev", years: "2" }]);
  });
});

describe("parseSearchValues", () => {
  it("ignores blank rows and reads each role's years as a whole number", () => {
    const result = parseSearchValues(
      values({
        roles: [
          { title: "Backend Engineer", years: " 5 " },
          { title: "", years: "" },
          { title: "Data Engineer", years: "" },
          { title: "  ", years: " " },
        ],
      }),
    );

    expect(result.data?.roles).toEqual([
      { title: "Backend Engineer", yearsExperience: 5 },
      { title: "Data Engineer" },
    ]);
  });

  it("reports invalid years against the role row", () => {
    const result = parseSearchValues(
      values({
        roles: [
          { title: "Backend Engineer", years: "" },
          { title: "Data Engineer", years: "2.5" },
        ],
      }),
    );

    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["roles", 1, "yearsExperience"],
        message: "Enter a whole number from 0 to 50.",
      }),
    ]);
  });

  it("requires a title for a row that has years", () => {
    const result = parseSearchValues(
      values({ roles: [{ title: "", years: "3" }] }),
    );

    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["roles", 0, "title"],
        message: "Enter a role.",
      }),
    ]);
  });

  it("merges duplicate roles after validation, keeping the larger years", () => {
    const result = parseSearchValues(
      values({
        roles: [
          { title: "Backend Engineer", years: "2" },
          { title: "Data Engineer", years: "" },
          { title: "backend engineer", years: "6" },
        ],
      }),
    );

    expect(result.data?.roles).toEqual([
      { title: "Backend Engineer", yearsExperience: 6 },
      { title: "Data Engineer" },
    ]);
  });

  it("counts the rows sent, before merging, against the five-role limit", () => {
    const rows = (count: number) =>
      Array.from({ length: count }, () => ({ title: "Dev", years: "" }));

    expect(parseSearchValues(values({ roles: rows(5) })).data?.roles).toEqual([
      { title: "Dev" },
    ]);
    expect(parseSearchValues(values({ roles: rows(6) })).error?.issues).toEqual(
      [
        expect.objectContaining({
          path: ["roles"],
          message: "Enter up to 5 roles.",
        }),
      ],
    );
  });
});

describe("searchHref", () => {
  it("writes each role with its years and never the old top-level years", () => {
    const href = searchHref(
      "/search",
      searchCriteriaSchema.parse({
        roles: [
          { title: "Backend Engineer", yearsExperience: 5 },
          { title: "Data Engineer" },
        ],
        location: "london",
        workMode: "hybrid",
      }),
    );

    expect(query(href).getAll("roles")).toEqual([
      "Backend Engineer",
      "Data Engineer",
    ]);
    expect(query(href).getAll("roleYears")).toEqual(["5", ""]);
    expect(query(href).has("yearsExperience")).toBe(false);
  });

  it("leaves role years out when no role has years", () => {
    const href = searchHref(
      "/search",
      searchCriteriaSchema.parse({
        roles: [{ title: "Backend Engineer" }, { title: "Data Engineer" }],
        location: "london",
        workMode: "hybrid",
      }),
    );

    expect(query(href).has("roleYears")).toBe(false);
  });

  it("round-trips through the URL", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: [
        { title: "Backend Engineer", yearsExperience: 0 },
        { title: "Data Engineer" },
      ],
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
  it("turns stored criteria into form values that parse back to the same criteria", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: [
        { title: "Backend Engineer", yearsExperience: 4 },
        { title: "Data Engineer" },
      ],
      location: "london",
      workMode: "hybrid",
      minSalary: 60000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
      skills: ["typescript"],
    });

    const formValues = criteriaToSearchValues(criteria);

    expect(formValues).toMatchObject({
      roles: [
        { title: "Backend Engineer", years: "4" },
        { title: "Data Engineer", years: "" },
      ],
      minSalary: "60000",
      skills: ["typescript"],
    });
    expect(formValues).not.toHaveProperty("yearsExperience");
    expect(parseSearchValues(formValues)).toEqual({
      success: true,
      data: criteria,
    });
  });

  it("leaves the optional fields empty when they were not set", () => {
    const formValues = criteriaToSearchValues(
      searchCriteriaSchema.parse({
        roles: [{ title: "Designer" }],
        location: "uk",
        workMode: "unspecified",
      }),
    );

    expect(formValues).toMatchObject({
      roles: [{ title: "Designer", years: "" }],
      minSalary: "",
      skills: [],
    });
  });

  it("carries a chosen level through form values and the results URL", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }],
      location: "london",
      workMode: "hybrid",
      seniority: "senior",
    });

    const values = criteriaToSearchValues(criteria);
    const href = searchHref("/search", criteria);
    const query = new URLSearchParams(href.split("?")[1]);

    expect(values.seniority).toBe("senior");
    expect(query.get("seniority")).toBe("senior");
    expect(parseSearchValues(readSearchValues(query)).data).toEqual(criteria);
    expect(
      parseSearchValues({ ...values, seniority: "" }).data,
    ).not.toHaveProperty("seniority");
  });
});
