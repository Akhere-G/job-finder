// @vitest-environment node
import { describe, expect, it } from "vitest";
import seedData from "@/lib/employers/seed-data.json";
import { normaliseName, parseSeedData } from "@/lib/employers/seed";

const employers = parseSeedData(seedData);

function duplicatesOf(values: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

describe("employer seed data", () => {
  it("lists every board key once", () => {
    const keys: string[] = [];
    for (const employer of employers) {
      for (const board of employer.boards) {
        keys.push(`${board.provider}/${board.region}/${board.boardToken}`);
      }
    }

    expect(duplicatesOf(keys)).toEqual([]);
  });

  it("lists every employer once, ignoring case and surrounding spaces", () => {
    const names = employers.map((employer) => normaliseName(employer.name));

    expect(duplicatesOf(names)).toEqual([]);
  });
});
