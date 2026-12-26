import type { SearchRole } from "@/lib/search/criteria";

export function mergeRoles(roles: readonly SearchRole[]): SearchRole[] {
  const merged = new Map<string, SearchRole>();
  for (const role of roles) {
    const key = role.title.trim().toLowerCase();
    if (!merged.has(key)) merged.set(key, { title: role.title });
  }
  return [...merged.values()];
}
