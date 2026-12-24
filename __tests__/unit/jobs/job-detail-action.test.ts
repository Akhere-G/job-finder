// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";

const { database, loadJobDetailForSearch } = vi.hoisted(() => ({
  database: {},
  loadJobDetailForSearch: vi.fn(),
}));

vi.mock("@/db/client", () => ({ db: database }));
vi.mock("@/lib/search/job-detail-for-search", () => ({
  loadJobDetailForSearch,
}));

const JOB_ID = "6f1c0b52-3f4e-4c8e-9a39-0f4c9d2a7b11";
const criteria = searchCriteriaSchema.parse({
  roles: ["Backend Engineer"],
  location: "uk",
  workMode: "remote",
});

describe("loadJobDetailForSearchAction", () => {
  beforeEach(() => {
    loadJobDetailForSearch.mockReset();
  });

  it("loads the job with its search from the shared database", async () => {
    const detail = { job: { title: "Backend Engineer" }, search: null };
    loadJobDetailForSearch.mockResolvedValue(detail);
    const { loadJobDetailForSearchAction } =
      await import("@/app/actions/job-detail");

    await expect(loadJobDetailForSearchAction(JOB_ID, criteria)).resolves.toBe(
      detail,
    );
    expect(loadJobDetailForSearch).toHaveBeenCalledWith(
      database,
      JOB_ID,
      criteria,
      { now: expect.any(Function) },
    );
  });

  it("returns null when the job is not available", async () => {
    loadJobDetailForSearch.mockResolvedValue(null);
    const { loadJobDetailForSearchAction } =
      await import("@/app/actions/job-detail");

    await expect(
      loadJobDetailForSearchAction(JOB_ID, null),
    ).resolves.toBeNull();
  });
});
