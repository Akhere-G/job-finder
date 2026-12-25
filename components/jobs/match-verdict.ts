import type {
  MatchBadge,
  MatchVerdict,
} from "@/lib/domain/scoring/rules-v3-types";

export const MATCH_VERDICTS = {
  strong_match: { label: "Strong match", tone: "sage" },
  worth_a_look: { label: "Worth a look", tone: "gold" },
  might_not_be_a_fit: { label: "Might not be a fit", tone: "grey" },
} as const satisfies Record<
  MatchVerdict,
  { label: string; tone: "sage" | "gold" | "grey" }
>;

export function badgesBesideVerdict(
  verdict: MatchVerdict,
  badges: readonly MatchBadge[],
): MatchBadge[] {
  const label = MATCH_VERDICTS[verdict].label;
  const shown: MatchBadge[] = [];
  for (const badge of badges) {
    if (badge.label !== label) shown.push(badge);
  }
  return shown;
}
