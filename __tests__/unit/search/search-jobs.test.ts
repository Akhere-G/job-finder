import { describe, expect, it, vi } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { searchJobs } from "@/lib/search/search-jobs";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/db/client", () => ({
  db: { query: { jobs: { findMany } } },
}));

describe("searchJobs", () => {
  it.each([
    ["remote", ["remote", "unspecified"]],
    ["hybrid", ["hybrid", "unspecified"]],
    ["in-office", ["in_office", "unspecified"]],
    ["unspecified", undefined],
  ] as const)(
    "returns eligible jobs for %s",
    async (workMode, allowedModes) => {
      const criteria = searchCriteriaSchema.parse({
        roles: ["Backend Engineer"],
        location: "london",
        workMode,
        minSalary: 55000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
      });
      const rows = [{ id: "eligible-job" }];
      findMany.mockResolvedValueOnce(rows);

      await expect(searchJobs(criteria)).resolves.toBe(rows);
      expect(findMany).toHaveBeenLastCalledWith({
        where: {
          closedAt: { isNull: true },
          locationScope: { ne: "non_uk" },
          ...(allowedModes && { workMode: { in: allowedModes } }),
        },
      });
    },
  );
});
