import { describe, expect, it } from "vitest";
import { defaultSavedSearchName } from "@/lib/domain/default-saved-search-name";

const MAX_NAME_LENGTH = 80;
const LONG_ROLE = "x".repeat(60);

describe("defaultSavedSearchName", () => {
  it("names the search after its role and location", () => {
    const name = defaultSavedSearchName({
      roles: ["backend engineer"],
      location: "london",
    });

    expect(name).toMatch(/backend engineer/i);
    expect(name).toMatch(/london/i);
  });

  it("starts with the first role when there are several", () => {
    const name = defaultSavedSearchName({
      roles: ["backend engineer", "platform engineer"],
      location: "leeds",
    });

    expect(name).toMatch(/backend engineer/i);
  });

  it("stays within 80 characters when the roles are long", () => {
    const name = defaultSavedSearchName({
      roles: [LONG_ROLE, `${LONG_ROLE}a`, `${LONG_ROLE}b`],
      location: "northern-ireland",
    });

    expect(name.length).toBeGreaterThan(0);
    expect(name.length).toBeLessThanOrEqual(MAX_NAME_LENGTH);
  });

  it("returns a name with no leading or trailing whitespace", () => {
    const name = defaultSavedSearchName({
      roles: [LONG_ROLE, "a b"],
      location: "northern-ireland",
    });

    expect(name).toBe(name.trim());
  });
});
