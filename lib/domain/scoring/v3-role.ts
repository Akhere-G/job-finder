import { matchRoleTitle } from "../role-families";
import { RULES_V3_WEIGHTS } from "./rules-v3-weights";

export type RoleMatch = {
  role: string | null;
  kind: "exact" | "family" | "none";
  points: number;
  reason?: string;
};

export function matchRole(
  targetRoles: readonly string[],
  jobTitle: string,
): RoleMatch {
  let family: RoleMatch | null = null;
  for (const role of targetRoles) {
    const match = matchRoleTitle(role, jobTitle);
    if (match.kind === "exact") {
      return {
        role,
        kind: "exact",
        points: RULES_V3_WEIGHTS.exactTitle,
        reason: `Title matches ${role}`,
      };
    }
    if (match.kind === "family" && !family) {
      family = {
        role,
        kind: "family",
        points: RULES_V3_WEIGHTS.familyTitle,
        reason: `Related ${match.family.label} role`,
      };
    }
  }
  return family ?? { role: null, kind: "none", points: 0 };
}
