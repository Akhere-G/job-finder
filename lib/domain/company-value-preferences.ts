import { buildWordMatcher, matchesAnyWord } from "./word-matcher";

export const COMPANY_VALUE_KEYS = [
  "learning",
  "work_life_balance",
  "flexible_hours",
  "diversity_inclusion",
  "social_impact",
  "sustainability",
  "transparency",
  "autonomy",
  "collaboration",
  "innovation",
] as const;

export type CompanyValueKey = (typeof COMPANY_VALUE_KEYS)[number];

export const COMPANY_VALUE_LABELS = {
  learning: "Learning and development",
  work_life_balance: "Work–life balance",
  flexible_hours: "Flexible hours",
  diversity_inclusion: "Diversity and inclusion",
  social_impact: "Social impact",
  sustainability: "Sustainability",
  transparency: "Transparency",
  autonomy: "Autonomy and ownership",
  collaboration: "Collaboration",
  innovation: "Innovation",
} satisfies Record<CompanyValueKey, string>;

const COMPANY_VALUE_PHRASES = {
  learning: [
    "learning",
    "learn",
    "development budget",
    "training",
    "conference",
    "conferences",
    "mentoring",
    "mentorship",
    "growth",
    "career development",
  ],
  work_life_balance: [
    "work-life balance",
    "work life balance",
    "work/life balance",
    "wellbeing",
    "well-being",
    "4-day week",
    "four-day week",
    "sabbatical",
  ],
  flexible_hours: [
    "flexible hours",
    "flexible working",
    "flexi-time",
    "flexitime",
    "core hours",
    "flexibility",
  ],
  diversity_inclusion: [
    "diversity",
    "diverse",
    "inclusion",
    "inclusive",
    "belonging",
    "equal opportunity",
    "equity",
  ],
  social_impact: [
    "impact",
    "social good",
    "mission-driven",
    "purpose",
    "community",
    "charity",
    "volunteering",
  ],
  sustainability: [
    "sustainability",
    "sustainable",
    "climate",
    "net zero",
    "carbon",
    "environment",
    "environmental",
  ],
  transparency: ["transparency", "transparent", "honesty", "honest"],
  autonomy: [
    "autonomy",
    "autonomous",
    "ownership",
    "own it",
    "trust",
    "empowered",
  ],
  collaboration: [
    "collaboration",
    "collaborative",
    "teamwork",
    "team player",
    "together",
  ],
  innovation: [
    "innovation",
    "innovative",
    "experiment",
    "experimentation",
    "curiosity",
    "curious",
  ],
} satisfies Record<CompanyValueKey, readonly string[]>;

const MATCHERS = new Map<CompanyValueKey, RegExp>();
for (const key of COMPANY_VALUE_KEYS) {
  MATCHERS.set(key, buildWordMatcher(COMPANY_VALUE_PHRASES[key]));
}

function anyLineNames(matcher: RegExp, lines: readonly string[]): boolean {
  for (const line of lines) if (matchesAnyWord(matcher, line)) return true;
  return false;
}

export function matchCompanyValues(
  chosen: readonly CompanyValueKey[],
  lines: readonly string[],
): CompanyValueKey[] {
  const matched: CompanyValueKey[] = [];
  for (const key of chosen) {
    const matcher = MATCHERS.get(key);
    if (matcher && anyLineNames(matcher, lines)) matched.push(key);
  }
  return matched;
}
