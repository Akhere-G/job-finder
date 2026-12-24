import * as z from "zod";

const USEFUL_RECALL = 0.5;
const TOP_COUNT = 3;
const USEFUL_SHARE_BAR = 0.8;

export const cvLabelSetSchema = z.array(
  z.strictObject({
    file: z.string().min(1),
    expectedRoles: z.array(z.string().min(1)),
    expectedSkills: z.array(z.string().min(1)),
    irrelevantTerms: z.array(z.string().min(1)),
  }),
);

export type CvLabel = z.infer<typeof cvLabelSetSchema>[number];

export type ScoredSuggestion = {
  roles: { title: string; yearsExperience?: number }[];
  skills: string[];
};

export type CvScore = {
  roleRecall: number;
  skillRecall: number;
  irrelevantInTopThree: boolean;
  useful: boolean;
};

export const UNREAD_CV_SCORE: CvScore = {
  roleRecall: 0,
  skillRecall: 0,
  irrelevantInTopThree: false,
  useful: false,
};

function overlaps(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  return left.includes(right) || right.includes(left);
}

function recall(expected: string[], found: string[]): number {
  if (expected.length === 0) return 1;
  const hits = expected.filter((term) =>
    found.some((value) => overlaps(value, term)),
  );
  return hits.length / expected.length;
}

export function scoreCvSuggestion(
  suggestion: ScoredSuggestion,
  label: CvLabel,
): CvScore {
  const titles = suggestion.roles.map(({ title }) => title);
  const roleRecall = recall(label.expectedRoles, titles);
  const skillRecall = recall(label.expectedSkills, suggestion.skills);
  const topValues = [
    ...titles.slice(0, TOP_COUNT),
    ...suggestion.skills.slice(0, TOP_COUNT),
  ];
  const irrelevantInTopThree = label.irrelevantTerms.some((term) =>
    topValues.some((value) => value.toLowerCase().includes(term.toLowerCase())),
  );
  return {
    roleRecall,
    skillRecall,
    irrelevantInTopThree,
    useful:
      roleRecall >= USEFUL_RECALL &&
      skillRecall >= USEFUL_RECALL &&
      !irrelevantInTopThree,
  };
}

export function summariseCvScores(scores: CvScore[]): {
  usefulShare: number;
  meetsBar: boolean;
} {
  const usefulShare =
    scores.length === 0
      ? 0
      : scores.filter(({ useful }) => useful).length / scores.length;
  return { usefulShare, meetsBar: usefulShare >= USEFUL_SHARE_BAR };
}
