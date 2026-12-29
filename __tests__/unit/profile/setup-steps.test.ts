import { describe, expect, it } from "vitest";
import {
  SETUP_STEPS,
  firstStepWithError,
} from "@/components/profile/setup-steps";

describe("firstStepWithError", () => {
  it("names the four setup steps in order", () => {
    expect(SETUP_STEPS.map((step) => step.label)).toEqual([
      "What you're looking for",
      "Experience",
      "Projects",
      "Preferences (optional)",
    ]);
  });

  it("returns the earliest step that holds a rejected field", () => {
    expect(firstStepWithError(["extraSkills", "experiences.1.endMonth"])).toBe(
      1,
    );
    expect(firstStepWithError(["projects.0.name", "homeTown"])).toBe(0);
    expect(firstStepWithError(["projects.0.skills"])).toBe(2);
    expect(firstStepWithError(["unwantedSectors", "experiences.0.title"])).toBe(
      1,
    );
    expect(firstStepWithError(["companyValues.0"])).toBe(3);
  });

  it("returns null when no field was rejected", () => {
    expect(firstStepWithError([])).toBeNull();
  });
});
