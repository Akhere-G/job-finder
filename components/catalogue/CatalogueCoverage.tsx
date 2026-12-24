import { connection } from "next/server";
import {
  loadCoverageSummary,
  type CoverageSummaryView,
} from "@/app/actions/coverage";
import { CoverageLine } from "./CoverageLine";
import { logCoverageFailure } from "./log-coverage-failure";

async function readSummary(): Promise<CoverageSummaryView | null> {
  try {
    return await loadCoverageSummary();
  } catch (error) {
    logCoverageFailure(error);
    return null;
  }
}

export default async function CatalogueCoverage({
  className,
}: {
  className?: string;
} = {}) {
  await connection();
  const summary = await readSummary();
  if (!summary) return null;

  return (
    <CoverageLine
      employerCount={summary.employerCount}
      checkedAt={summary.checkedAt}
      className={className}
    />
  );
}
