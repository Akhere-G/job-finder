import type { SearchRole } from "@/lib/search/criteria";

export function profileYearsPrefill(roles: readonly SearchRole[]): string {
  let largest: number | undefined;
  for (const { yearsExperience } of roles) {
    if (yearsExperience === undefined) continue;
    if (largest === undefined || yearsExperience > largest) {
      largest = yearsExperience;
    }
  }
  return largest === undefined ? "" : String(largest);
}
