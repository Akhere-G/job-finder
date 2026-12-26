import { describe, expect, it } from "vitest";
import { DEFAULT_DIRECTORY_QUERY } from "@/lib/domain/employer-browse";
import {
  activeFilterCount,
  directoryHref,
  employerHref,
  readDirectoryQuery,
  readPageParam,
} from "@/lib/search/employer-directory-query";

describe("readDirectoryQuery", () => {
  it("reads every filter, the sort and the page", () => {
    expect(
      readDirectoryQuery({
        role: "  Data engineer ",
        location: "manchester",
        remote: "1",
        hybrid: "1",
        pay: "1",
        level: "senior",
        skill: "Python",
        sector: "fintech",
        size: "scaleup",
        sponsor: "1",
        sort: "size",
        page: "3",
      }),
    ).toEqual({
      role: "Data engineer",
      location: "manchester",
      remote: true,
      hybrid: true,
      showsPay: true,
      level: "senior",
      skill: "Python",
      sector: "fintech",
      size: "scaleup",
      sponsor: true,
      sort: "size",
      page: 3,
    });
  });

  it.each([
    ["nothing", {}],
    [
      "unknown or malformed values",
      {
        role: "",
        location: "atlantis",
        remote: "yes",
        level: "intern",
        skill: "x".repeat(41),
        sector: "space",
        size: "unknown",
        sponsor: "true",
        sort: "biggest",
        page: "0",
      },
    ],
    ["a role over the length limit", { role: "r".repeat(61) }],
    ["a non-numeric page", { page: "2abc" }],
  ])("falls back to the defaults for %s", (_, params) => {
    expect(readDirectoryQuery(params)).toEqual(DEFAULT_DIRECTORY_QUERY);
  });

  it("reads the first value of a repeated parameter", () => {
    expect(readDirectoryQuery({ sort: ["roles", "pay"] }).sort).toBe("roles");
  });
});

describe("directoryHref", () => {
  it("keeps only the values that differ from the defaults", () => {
    expect(directoryHref(DEFAULT_DIRECTORY_QUERY)).toBe("/employers");
    expect(
      directoryHref({
        ...DEFAULT_DIRECTORY_QUERY,
        role: "Data engineer",
        remote: true,
        sort: "recent",
        page: 2,
      }),
    ).toBe("/employers?role=Data+engineer&remote=1&sort=recent&page=2");
  });

  it("round-trips through readDirectoryQuery", () => {
    const query = {
      ...DEFAULT_DIRECTORY_QUERY,
      location: "london",
      showsPay: true,
      level: "lead" as const,
      skill: "Go",
      sector: "healthtech" as const,
      size: "enterprise" as const,
      sponsor: true,
    };
    const params = new URL(directoryHref(query), "https://example.test")
      .searchParams;

    expect(readDirectoryQuery(Object.fromEntries(params))).toEqual(query);
  });
});

describe("activeFilterCount", () => {
  it("counts the filters that are on, not the sort or page", () => {
    expect(activeFilterCount(DEFAULT_DIRECTORY_QUERY)).toBe(0);
    expect(
      activeFilterCount({
        ...DEFAULT_DIRECTORY_QUERY,
        role: "SRE",
        remote: true,
        hybrid: true,
        sector: "edtech",
        sponsor: true,
        sort: "pay",
        page: 4,
      }),
    ).toBe(5);
  });
});

describe("employer page links", () => {
  it("links to an employer and its later pages", () => {
    expect(employerHref("abc")).toBe("/employers/abc");
    expect(employerHref("abc", 1)).toBe("/employers/abc");
    expect(employerHref("abc", 3)).toBe("/employers/abc?page=3");
  });

  it.each([
    [{ page: "4" }, 4],
    [{ page: "0" }, 1],
    [{ page: "x" }, 1],
    [{}, 1],
  ])("reads the page from %o", (params, expected) => {
    expect(readPageParam(params)).toBe(expected);
  });
});
