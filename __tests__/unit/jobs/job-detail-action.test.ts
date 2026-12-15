// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { database, loadJobDetail } = vi.hoisted(() => ({
  database: {},
  loadJobDetail: vi.fn(),
}));

vi.mock("@/db/client", () => ({ db: database }));
vi.mock("@/lib/jobs/job-detail", () => ({ loadJobDetail }));

const JOB_ID = "6f1c0b52-3f4e-4c8e-9a39-0f4c9d2a7b11";

describe("loadJobDetailAction", () => {
  beforeEach(() => {
    loadJobDetail.mockReset();
  });

  it("loads the job detail for the ID from the shared database", async () => {
    const detail = { title: "Backend Engineer" };
    loadJobDetail.mockResolvedValue(detail);
    const { loadJobDetailAction } = await import("@/app/actions/job-detail");

    await expect(loadJobDetailAction(JOB_ID)).resolves.toBe(detail);
    expect(loadJobDetail).toHaveBeenCalledWith(database, JOB_ID);
  });

  it("returns null when the job is not available", async () => {
    loadJobDetail.mockResolvedValue(null);
    const { loadJobDetailAction } = await import("@/app/actions/job-detail");

    await expect(loadJobDetailAction(JOB_ID)).resolves.toBeNull();
  });
});
