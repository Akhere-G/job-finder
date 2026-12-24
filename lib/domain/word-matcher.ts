import { escapeRegExp } from "@/lib/domain/escape-regexp";

export function buildWordMatcher(terms: readonly string[]): RegExp {
  const longestFirst = [...terms].sort((a, b) => b.length - a.length);
  const alternation = longestFirst.map(escapeRegExp).join("|");
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternation})(?![\\p{L}\\p{N}])`,
    "giu",
  );
}

export function matchesAnyWord(matcher: RegExp, text: string): boolean {
  return text.search(matcher) !== -1;
}
