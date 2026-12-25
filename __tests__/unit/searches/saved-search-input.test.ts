import { describe, expect, it } from "vitest";
import { criteriaRequestSchema } from "@/lib/searches/saved-search-input";

describe("criteriaRequestSchema", () => {
  it("accepts null years inside a role and reads it as a role without years", () => {
    const result = criteriaRequestSchema.safeParse({
      roles: [{ title: "Data Engineer", yearsExperience: null }],
      location: "uk",
      workMode: "remote",
    });

    expect(result.error).toBeUndefined();
    expect(result.data?.roles).toEqual([{ title: "Data Engineer" }]);
  });
});
