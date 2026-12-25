import { describe, expect, it } from "vitest";
import { RULES_V2_WEIGHTS } from "@/lib/config/parse-config";
import { seniorityFit } from "@/lib/domain/scoring/seniority-fit";

const ROLE = "Backend Engineer";

describe("seniorityFit", () => {
  it("rewards a job whose band holds the user's years", () => {
    expect(seniorityFit(3, "mid", ROLE, RULES_V2_WEIGHTS)).toMatchObject({
      points: RULES_V2_WEIGHTS.seniorityFit,
      reason: `Seniority suits your 3 years as ${ROLE}`,
      confirms: "experience",
    });
  });

  it("gives a little credit one band away", () => {
    expect(seniorityFit(5, "mid", ROLE, RULES_V2_WEIGHTS)?.points).toBe(
      RULES_V2_WEIGHTS.seniorityFit,
    );
    expect(seniorityFit(4, "senior", ROLE, RULES_V2_WEIGHTS)?.points).toBe(
      RULES_V2_WEIGHTS.seniorityNear,
    );
  });

  it("penalises a job far below the user's years more the further below it is", () => {
    const twoBelow = seniorityFit(8, "mid", ROLE, RULES_V2_WEIGHTS);
    const internship = seniorityFit(5, "intern", ROLE, RULES_V2_WEIGHTS);
    const farIntern = seniorityFit(12, "intern", ROLE, RULES_V2_WEIGHTS);

    expect(twoBelow?.points).toBe(-RULES_V2_WEIGHTS.seniorityFarBelowPenalty);
    expect(internship?.points).toBeLessThanOrEqual(
      -RULES_V2_WEIGHTS.seniorityFarBelowPenalty,
    );
    expect(farIntern?.points).toBeLessThan(twoBelow?.points ?? 0);
  });

  it("names the gap when a job asks for far more experience", () => {
    expect(seniorityFit(2, "lead", ROLE, RULES_V2_WEIGHTS)).toEqual({
      feature: "seniority",
      points: -RULES_V2_WEIGHTS.seniorityAbovePenalty,
      gap: `Asks for more experience than your 2 years as ${ROLE}`,
    });
  });

  it("says nothing when the years or the job's seniority are unknown", () => {
    expect(seniorityFit(undefined, "senior", ROLE, RULES_V2_WEIGHTS)).toBe(
      undefined,
    );
    expect(seniorityFit(4, "unknown", ROLE, RULES_V2_WEIGHTS)).toBe(undefined);
  });
});
