import { describe, expect, it } from "vitest";
import { classifyLocation } from "@/lib/domain/classify-location";

describe("classifyLocation", () => {
  it.each([
    ["London", "uk", ["London"]],
    ["London, UK", "uk", ["London"]],
    ["Remote - UK", "uk", []],
    ["Remote (EMEA)", "remote_uk_eligible", []],
    ["Remote - US", "non_uk", []],
    ["Berlin, Germany", "non_uk", []],
    ["Hybrid – Manchester or London", "uk", ["Manchester", "London"]],
    ["Edinburgh", "uk", ["Edinburgh"]],
    ["Belfast", "uk", ["Belfast"]],
    ["", "unknown", []],
    ["   ", "unknown", []],
    ["Anywhere", "remote_uk_eligible", []],
    ["Remote", "unknown", []],
    ["Dublin, Ireland", "non_uk", []],
    ["Belfast, Northern Ireland", "uk", ["Belfast", "Northern Ireland"]],
    ["Brighton or New York", "uk", ["Brighton"]],
  ])("classifies %j as %s", (text, scope, places) => {
    expect(classifyLocation(text)).toEqual({ scope, places });
  });

  it("matches whole words only", () => {
    expect(classifyLocation("Cambridgeshire")).toEqual({
      scope: "unknown",
      places: [],
    });
  });
});
