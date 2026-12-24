import { describe, expect, it } from "vitest";
import { buildWordMatcher, matchesAnyWord } from "@/lib/domain/word-matcher";

describe("buildWordMatcher", () => {
  it("prefers the longest term when terms overlap", () => {
    const matcher = buildWordMatcher(["data", "data engineer"]);

    expect("Senior Data Engineer".match(matcher)).toEqual(["Data Engineer"]);
  });

  it("matches terms literally even when they contain metacharacters", () => {
    const matcher = buildWordMatcher(["c++"]);

    expect(matchesAnyWord(matcher, "C++ Developer")).toBe(true);
    expect(matchesAnyWord(matcher, "C Developer")).toBe(false);
  });
});

describe("matchesAnyWord", () => {
  it.each([
    ["Head of AI", true],
    ["ML/AI Engineer", true],
    ["Mail Room", false],
    ["Thai Chef", false],
    ["ÉaiÉ", false],
  ])("matches %j against ai as a whole word: %s", (text, expected) => {
    expect(matchesAnyWord(buildWordMatcher(["ai"]), text)).toBe(expected);
  });

  it("gives the same answer every time the same matcher is reused", () => {
    const matcher = buildWordMatcher(["engineer"]);

    expect(matchesAnyWord(matcher, "Engineer")).toBe(true);
    expect(matchesAnyWord(matcher, "Engineer")).toBe(true);
    expect(matchesAnyWord(matcher, "Senior Engineer")).toBe(true);
  });
});
