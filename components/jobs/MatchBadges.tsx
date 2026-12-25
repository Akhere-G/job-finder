import { Badge } from "@/components/ui/badge";
import type {
  MatchBadge,
  MatchVerdict,
} from "@/lib/domain/scoring/rules-v3-types";

const VERDICT_LABELS = {
  strong_match: "Strong match",
  worth_a_look: "Worth a look",
  might_not_be_a_fit: "Might not be a fit",
} satisfies Record<MatchVerdict, string>;

export function VerdictBadge({ verdict }: { verdict: MatchVerdict }) {
  if (verdict === "might_not_be_a_fit") return null;
  return (
    <Badge tone={verdict === "strong_match" ? "sage" : "gold"}>
      {VERDICT_LABELS[verdict]}
    </Badge>
  );
}

export function MatchBadgeList({ badges }: { badges: readonly MatchBadge[] }) {
  return badges.map((badge) => (
    <Badge key={badge.label} tone={badge.tone}>
      {badge.label}
    </Badge>
  ));
}
