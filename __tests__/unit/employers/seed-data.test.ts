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

  it("gives every employer a sector", () => {
    const missing: string[] = [];
    for (const employer of employers) {
      if (!employer.sector) missing.push(employer.name);
    }

    expect(missing).toEqual([]);
  });
});

describe("parseSeedData employer profile", () => {
  const base = {
    name: "Acme",
    websiteUrl: "https://acme.com",
    boards: [{ provider: "ashby", region: "global", boardToken: "acme" }],
  };

  it("defaults the size to unknown and leaves sector and sponsor unset", () => {
    const [employer] = parseSeedData([base]);

    expect(employer.sizeBand).toBe("unknown");
    expect(employer.sector).toBeUndefined();
    expect(employer.sponsorRegister).toBeUndefined();
  });

  it.each([
    ["an unknown sector", { sector: "space" }],
    ["an unknown size band", { sizeBand: "huge" }],
    ["a sponsor check without a date", { sponsorRegister: { listed: true } }],
    [
      "a sponsor check with a malformed date",
      { sponsorRegister: { listed: true, checkedOn: "26/12/2026" } },
    ],
  ])("rejects %s", (_, profile) => {
    expect(() => parseSeedData([{ ...base, ...profile }])).toThrow();
  });
});
