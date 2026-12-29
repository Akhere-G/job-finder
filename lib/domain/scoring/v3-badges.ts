import type { MatchBadge, RankedBadge } from "./rules-v3-types";
import { BADGE_RANK, MAX_BADGES } from "./rules-v3-weights";

export function warningBadge(label: string): RankedBadge {
  return { label, tone: "red", rank: BADGE_RANK.warning };
}

export function positiveBadge(label: string): RankedBadge {
  return { label, tone: "sage", rank: BADGE_RANK.positive };
}

export function preferenceBadge(label: string): RankedBadge {
  return { label, tone: "sage", rank: BADGE_RANK.preference };
}

export function infoBadge(label: string): RankedBadge {
  return { label, tone: "grey", rank: BADGE_RANK.info };
}

export function skillSourceBadge(label: string): RankedBadge {
  return { label, tone: "grey", rank: BADGE_RANK.skillSource };
}

export function pickBadges(badges: readonly RankedBadge[]): MatchBadge[] {
  const ordered = [...badges].sort((a, b) => a.rank - b.rank);
  const picked: MatchBadge[] = [];
  for (const { label, tone } of ordered.slice(0, MAX_BADGES)) {
    picked.push({ label, tone });
  }
  return picked;
}
