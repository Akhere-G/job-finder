import { infoBadge, positiveBadge, warningBadge } from "./v3-badges";
import type {
  FeatureResult,
  ScorableJobV3,
  ScoringProfile,
} from "./rules-v3-types";
import {
  PAY_GATE_SHARE,
  RULES_V3_WEIGHTS,
  WORKING_DAYS_PER_YEAR,
} from "./rules-v3-weights";

const PAY_NOT_LISTED: FeatureResult = {
  points: RULES_V3_WEIGHTS.payNotListed,
  badges: [infoBadge("Pay not listed")],
};

function annualise(amount: number, period: string | null): number | null {
  if (period === "year") return amount;
  if (period === "day") return amount * WORKING_DAYS_PER_YEAR;
  return null;
}

type PayJob = Pick<
  ScorableJobV3,
  "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod"
>;
type PayProfile = Pick<
  ScoringProfile,
  "minimumPay" | "payCurrency" | "payPeriod"
>;

export function payV3(profile: PayProfile, job: PayJob): FeatureResult {
  const top = job.salaryMax ?? job.salaryMin;
  if (top === null) return PAY_NOT_LISTED;
  if (profile.minimumPay === null) return { points: RULES_V3_WEIGHTS.payMeets };
  const jobTop = annualise(top, job.salaryPeriod);
  const minimum = annualise(profile.minimumPay, profile.payPeriod);
  if (
    jobTop === null ||
    minimum === null ||
    job.salaryCurrency !== profile.payCurrency
  ) {
    return { points: RULES_V3_WEIGHTS.payNotListed };
  }
  if (jobTop >= minimum) {
    return {
      points: RULES_V3_WEIGHTS.payMeets,
      badges: [positiveBadge("Pays your minimum")],
      reason: "Pay reaches your minimum",
    };
  }
  return {
    points: RULES_V3_WEIGHTS.payBelow,
    badges: [warningBadge("Below your pay")],
    watchOut: "Top of the pay range is below your minimum",
    gate: jobTop < minimum * PAY_GATE_SHARE ? "pay" : undefined,
  };
}
