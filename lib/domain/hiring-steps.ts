import { buildWordMatcher, matchesAnyWord } from "@/lib/domain/word-matcher";

const HIRING_STEP_TERMS = [
  "interview",
  "interviews",
  "interviewing",
  "stage",
  "stages",
  "round",
  "rounds",
  "assessment",
  "assessments",
  "screen",
  "screening",
  "call",
  "calls",
  "recruiter",
  "recruiters",
  "recruitment",
  "hiring manager",
  "hiring process",
  "take-home",
  "task",
  "test",
  "tests",
  "challenge",
  "exercise",
  "presentation",
  "panel",
  "onsite",
  "on-site",
  "offer",
  "apply",
  "application",
  "applications",
  "cv",
  "resume",
  "résumé",
  "cover letter",
  "references",
  "reference check",
  "background check",
  "shortlist",
  "shortlisted",
  "step",
  "steps",
  "timeline",
];

const HIRING_STEP_MATCHER = buildWordMatcher(HIRING_STEP_TERMS);

export function namesHiringStep(line: string): boolean {
  return matchesAnyWord(HIRING_STEP_MATCHER, line);
}
