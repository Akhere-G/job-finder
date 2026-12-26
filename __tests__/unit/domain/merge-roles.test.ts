import { describe, expect, it } from "vitest";
import { mergeRoles } from "@/lib/domain/merge-roles";

describe("mergeRoles", () => {
  it("leaves distinct roles in their order", () => {
    const roles = [{ title: "Data Engineer" }, { title: "Backend Engineer" }];

    expect(mergeRoles(roles)).toEqual(roles);
  });

  it("merges titles that match after trimming and lower-casing into the first row's title and position", () => {
    expect(
      mergeRoles([
        { title: "Backend Engineer" },
        { title: "Data Engineer" },
        { title: "  BACKEND engineer " },
      ]),
    ).toEqual([{ title: "Backend Engineer" }, { title: "Data Engineer" }]);
  });
});
