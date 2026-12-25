export const RULES_V3_VERSION = "rules-v3";

export const RULES_V3_WEIGHTS = {
  senioritySameBand: 35,
  seniorityBelow: 20,
  seniorityAbove: -25,
  seniorityUnknown: 10,
  exactTitle: 25,
  familyTitle: 15,
  requiredSkills: 20,
  requiredSkillsUnknown: 10,
  niceToHaveSkills: 5,
  payMeets: 10,
  payNotListed: 3,
  payBelow: -15,
  placeFits: 10,
  placeUnknown: 5,
  recentWeek: 5,
} as const;

export const SKILL_SOURCE_WEIGHTS = {
  experience: 1,
  extra: 0.5,
  project: 0.3,
} as const;

export const STRONG_MATCH_SCORE = 70;
export const WORTH_A_LOOK_SCORE = 45;
export const MAX_BADGES = 4;
export const MAX_MISSING_SKILLS_NAMED = 3;
export const MAX_REASONS = 3;
export const SKILL_COVERAGE_BADGE_SHARE = 0.6;
export const PAY_GATE_SHARE = 0.9;
export const WORKING_DAYS_PER_YEAR = 220;
export const YEARS_ASKED_TOLERANCE = 2;
export const GATED_BANDS_ABOVE = 2;
export const RECENT_DAYS = 7;

export const BADGE_RANK = {
  warning: 0,
  skillSource: 1,
  positive: 2,
  info: 3,
} as const;
