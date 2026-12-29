export const RULES_V3_VERSION = "rules-v3.2";

export const RULES_V3_WEIGHTS = {
  senioritySameBand: 25,
  seniorityBelow: 12,
  seniorityAbove: -25,
  seniorityUnknown: 7,
  exactTitle: 20,
  familyTitle: 12,
  similarExperience: 18,
  similarProjects: 4,
  requiredSkills: 13,
  requiredSkillsUnknown: 6,
  niceToHaveSkills: 3,
  payMeets: 6,
  payNotListed: 2,
  payBelow: -15,
  placeFits: 6,
  placeUnknown: 3,
  recentWeek: 2,
  desiredSector: 3,
  companySize: 2,
  companyValues: 3,
  licensedSponsor: 3,
  employmentType: 2,
} as const;

export const SKILL_SOURCE_WEIGHTS = {
  experience: 1,
  extra: 0.5,
  project: 0.3,
} as const;

export const EXPERIENCE_TITLE_SHARES = {
  exact: 1,
  family: 0.6,
} as const;

export const EXPERIENCE_RECENCY = [
  { withinMonths: 24, share: 1 },
  { withinMonths: 60, share: 0.6 },
] as const;
export const OLD_EXPERIENCE_SHARE = 0.3;
export const FULL_EXPERIENCE_MONTHS = 12;
export const SIMILAR_PROJECT_SHARE = 0.5;

export const STRONG_MATCH_SCORE = 70;
export const WORTH_A_LOOK_SCORE = 45;
export const DAILY_MATCH_MIN_SCORE = 55;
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
  preference: 1,
  skillSource: 2,
  positive: 3,
  info: 4,
} as const;
