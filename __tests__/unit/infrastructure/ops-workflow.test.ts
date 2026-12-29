import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const OPS_WORKFLOW = ".github/workflows/ops.yml";
const TASKS = [
  "seed",
  "refresh",
  "backfill-job-insights",
  "reclassify-locations",
  "classify-employment-types",
];

function readWorkflow(): string {
  return readFileSync(join(process.cwd(), OPS_WORKFLOW), "utf8");
}

describe("Ops workflow", () => {
  const workflow = readWorkflow();

  it("is started by hand with one of the database tasks", () => {
    expect(workflow).toContain("workflow_dispatch:");
    for (const task of TASKS) {
      expect(workflow).toContain(`          - ${task}`);
      expect(workflow).toContain(`run: npm run db:${task}`);
    }
  });

  it("runs every task against the migration credential without printing it", () => {
    expect(workflow).toContain(
      "DATABASE_URL: ${{ secrets.MIGRATION_DATABASE_URL }}",
    );
    expect(workflow).not.toMatch(/echo[^\n]*DATABASE_URL/);
  });

  it("reads the repository only and never overlaps another ops run", () => {
    expect(workflow).toMatch(/permissions:\n {2}contents: read/);
    expect(workflow).toContain("group: ops");
    expect(workflow).toContain("cancel-in-progress: false");
    expect(workflow).toContain("timeout-minutes: 60");
  });
});
