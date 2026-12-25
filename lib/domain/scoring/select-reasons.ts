import { FEATURE_ORDER, type Contribution } from "./scoring-types";

export function byStrength(
  contributions: readonly Contribution[],
): Contribution[] {
  return contributions
    .filter((contribution) => contribution.points > 0)
    .toSorted(
      (a, b) =>
        b.points - a.points ||
        FEATURE_ORDER.indexOf(a.feature) - FEATURE_ORDER.indexOf(b.feature),
    );
}

export function selectReasons(
  contributions: readonly Contribution[],
  max: number,
): string[] {
  const reasons: string[] = [];
  const used = new Set<Contribution["feature"]>();
  for (const contribution of byStrength(contributions)) {
    if (reasons.length === max) break;
    if (!contribution.reason || used.has(contribution.feature)) continue;
    used.add(contribution.feature);
    reasons.push(contribution.reason);
  }
  return reasons;
}
