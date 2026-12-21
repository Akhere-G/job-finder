import { createHash } from "node:crypto";
import type { CanonicalCriteria } from "@/lib/domain/canonicalise-criteria";

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const members = Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, member]) => `${JSON.stringify(key)}:${stableJson(member)}`);
    return `{${members.join(",")}}`;
  }
  return JSON.stringify(value);
}

export function criteriaHash(canonical: CanonicalCriteria): string {
  return createHash("sha256").update(stableJson(canonical)).digest("hex");
}
