import { describe, expect, it } from "vitest";
import { classifySeniority } from "@/lib/domain/classify-seniority";

describe("classifySeniority", () => {
  it.each([
    ["Software Engineering Intern", "intern"],
    ["Junior Backend Engineer", "junior"],
    ["Backend Engineer", "unknown"],
    ["Mid-level Frontend Developer", "mid"],
    ["Senior Product Manager", "senior"],
    ["Sr. Data Engineer", "senior"],
    ["Staff Software Engineer", "lead"],
    ["Senior Staff Engineer", "lead"],
    ["Tech Lead, Platform", "lead"],
    ["Head of Engineering", "lead"],
    ["Seniority Programme Coordinator", "unknown"],
  ])("classifies %j as %s", (title, seniority) => {
    expect(classifySeniority(title)).toBe(seniority);
  });
});
