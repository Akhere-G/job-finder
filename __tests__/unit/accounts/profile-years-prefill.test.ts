import { describe, expect, it } from "vitest";
import { profileYearsPrefill } from "@/lib/accounts/profile-years-prefill";

describe("profileYearsPrefill", () => {
  it("uses the largest years among the roles", () => {
    expect(
      profileYearsPrefill([
        { title: "Backend Engineer", yearsExperience: 3 },
        { title: "Data Engineer" },
        { title: "Platform Engineer", yearsExperience: 7 },
      ]),
    ).toBe("7");
  });

  it("keeps zero years as a value", () => {
    expect(
      profileYearsPrefill([
        { title: "Graduate Engineer", yearsExperience: 0 },
        { title: "Data Engineer" },
      ]),
    ).toBe("0");
  });

  it("is blank when no role has years", () => {
    expect(
      profileYearsPrefill([
        { title: "Backend Engineer" },
        { title: "Data Engineer" },
      ]),
    ).toBe("");
  });
});
