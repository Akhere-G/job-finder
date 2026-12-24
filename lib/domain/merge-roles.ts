import type { SearchRole } from "@/lib/search/criteria";

function largerYears(
  current: number | undefined,
  candidate: number | undefined,
): number | undefined {
  if (current === undefined) return candidate;
  if (candidate === undefined) return current;
  return Math.max(current, candidate);
}

export function mergeRoles(roles: readonly SearchRole[]): SearchRole[] {
  const merged = new Map<string, SearchRole>();
  for (const role of roles) {
    const key = role.title.trim().toLowerCase();
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...role });
      continue;
    }
    const yearsExperience = largerYears(
      existing.yearsExperience,
      role.yearsExperience,
    );
    merged.set(key, {
      title: existing.title,
      ...(yearsExperience !== undefined && { yearsExperience }),
    });
  }
  return [...merged.values()];
}
