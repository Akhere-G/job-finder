import { describe, expect, it, vi } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { searchAndRankJobs, searchJobs } from "@/lib/search/search-jobs";
import { jobFixture } from "./search-test-fixtures";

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
        roles: [{ title: "Backend Engineer" }],
        location: "london",
        workMode,
        minSalary: 55000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
      });
      const rows = [{ id: "eligible-job" }];
      findMany.mockResolvedValueOnce(rows);

      await expect(searchJobs(criteria)).resolves.toBe(rows);
      expect(findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            closedAt: { isNull: true },
            locationScope: { ne: "non_uk" },
            ...(allowedModes && { workMode: { in: allowedModes } }),
          }),
        }),
      );
      if (allowedModes === undefined) {
        expect(findMany).not.toHaveBeenLastCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({ workMode: expect.anything() }),
          }),
        );
      }
    },
  );
});

describe("searchAndRankJobs", () => {
  const criteria = searchCriteriaSchema.parse({
    roles: [{ title: "Backend Engineer" }],
    location: "london",
    workMode: "hybrid",
  });

  it("puts the highest score first even when the weaker listing is newer", async () => {
    const strong = jobFixture({ id: "strong" });
    const weak = jobFixture({
      id: "weak",
      title: "Product Designer",
      workMode: "unspecified",
      firstSeenAt: new Date("2026-12-02T09:00:00Z"),
    });
    findMany.mockResolvedValueOnce([weak, strong]);

    const ranked = await searchAndRankJobs(criteria);

    expect(ranked.map(({ job }) => job.id)).toEqual(["strong", "weak"]);
  });

  it("orders equal scores by newest first-seen time", async () => {
    const earlier = jobFixture({ id: "earlier" });
    const later = jobFixture({
      id: "later",
      firstSeenAt: new Date("2026-12-02T09:00:00Z"),
    });
    findMany.mockResolvedValueOnce([earlier, later]);

    const ranked = await searchAndRankJobs(criteria);

    expect(ranked.map(({ job }) => job.id)).toEqual(["later", "earlier"]);
  });

  it("orders equal scores and first-seen times by ascending job ID", async () => {
    const first = jobFixture({ id: "00000000-0000-4000-8000-000000000001" });
    const second = jobFixture({ id: "00000000-0000-4000-8000-000000000002" });
    findMany.mockResolvedValueOnce([second, first]);

    const ranked = await searchAndRankJobs(criteria);

    expect(ranked.map(({ job }) => job.id)).toEqual([first.id, second.id]);
  });
});
