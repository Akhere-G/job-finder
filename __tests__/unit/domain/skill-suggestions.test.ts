import { describe, expect, it } from "vitest";
import {
  MAX_SKILL_SUGGESTIONS,
  suggestSkills,
} from "@/lib/domain/skill-suggestions";

describe("suggestSkills", () => {
  it("suggests nothing until something is typed", () => {
    expect(suggestSkills(" ", [])).toEqual([]);
  });

  it("matches the start of a skill name, ignoring case", () => {
    expect(suggestSkills("type", [])).toContain("TypeScript");
  });

  it("matches a skill through its alias or short form", () => {
    expect(suggestSkills("ts", [])).toContain("TypeScript");
  });

  it("leaves out skills already chosen, whatever their case", () => {
    expect(suggestSkills("type", ["typescript"])).not.toContain("TypeScript");
  });

  it("offers at most the suggestion limit", () => {
    expect(suggestSkills("a", []).length).toBe(MAX_SKILL_SUGGESTIONS);
  });
});
