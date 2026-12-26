import { describe, expect, it } from "vitest";
import {
  MAX_ROLE_SUGGESTIONS,
  ROLE_SUGGESTIONS,
  suggestRoles,
} from "@/lib/domain/role-suggestions";
import { MAX_ROLE_LENGTH } from "@/lib/search/criteria";

describe("ROLE_SUGGESTIONS", () => {
  it("lists common tech roles once each, within the role length limit", () => {
    const titles = new Set<string>();
    for (const { title } of ROLE_SUGGESTIONS) {
      expect(title.length).toBeLessThanOrEqual(MAX_ROLE_LENGTH);
      titles.add(title.toLowerCase());
    }

    expect(titles.size).toBe(ROLE_SUGGESTIONS.length);
    expect(titles).toContain("frontend engineer");
    expect(titles).toContain("backend engineer");
  });
});

describe("suggestRoles", () => {
  it("suggests nothing until something is typed", () => {
    expect(suggestRoles("  ", [])).toEqual([]);
  });

  it("matches the start of any word, ignoring case", () => {
    const suggestions = suggestRoles("ENG", []);

    expect(suggestions).toContain("Frontend Engineer");
    expect(suggestions).toContain("Engineering Manager");
  });

  it("lists titles that start with the text before the others", () => {
    const suggestions = suggestRoles("data", []);

    expect(suggestions.slice(0, 3)).toEqual([
      "Data Engineer",
      "Data Scientist",
      "Data Analyst",
    ]);
  });

  it("matches a phrase across words", () => {
    expect(suggestRoles("front end", [])).toContain("Frontend Engineer");
    expect(suggestRoles("machine le", [])).toEqual([
      "Machine Learning Engineer",
    ]);
  });

  it("finds a role by its short form", () => {
    expect(suggestRoles("sre", [])).toEqual(["Site Reliability Engineer"]);
    expect(suggestRoles("ux", [])).toContain("UX Designer");
  });

  it("never matches inside a word", () => {
    expect(suggestRoles("end", [])).not.toContain("Frontend Engineer");
  });

  it("leaves out roles already chosen, ignoring case and spaces", () => {
    expect(suggestRoles("backend", [" backend engineer "])).not.toContain(
      "Backend Engineer",
    );
  });

  it("returns at most eight suggestions", () => {
    expect(suggestRoles("e", []).length).toBe(MAX_ROLE_SUGGESTIONS);
  });
});
