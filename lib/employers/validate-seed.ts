import { isHTTPError, isTimeoutError } from "ky";
import type { BoardAdapters, BoardReference } from "../ats/job-api";
import { classifyLocation } from "../domain/classify-location";
import { isTechJobTitle } from "../domain/tech-job-title";
import { approvedApplyUrl } from "../jobs/apply-url";
import type { EmployerSeed } from "./seed";

async function validateBoard(
  employer: EmployerSeed,
  board: BoardReference,
  adapters: BoardAdapters,
) {
  const identity = {
    employerName: employer.name,
    provider: board.provider,
    region: board.region,
    boardToken: board.boardToken,
  };

  try {
    const snapshot = await adapters[board.provider].fetchBoard(board);
    const ukJobs = snapshot.jobs.filter((job) => {
      const { scope } = classifyLocation(
        job.locationText ?? "",
        job.locationHints,
      );
      return (
        (scope === "uk" || scope === "remote_uk_eligible") &&
        approvedApplyUrl(job.applyUrl, job.externalSource, employer.websiteUrl)
      );
    });

    return {
      ...identity,
      status: snapshot.complete ? ("ok" as const) : ("incomplete" as const),
      jobCount: snapshot.jobs.length,
      ukJobCount: ukJobs.length,
      techUkJobCount: ukJobs.filter((job) => isTechJobTitle(job.title)).length,
    };
  } catch (error) {
    const failure = isHTTPError(error)
      ? `HTTP ${error.response.status}`
      : isTimeoutError(error)
        ? "Provider request timed out"
        : "Unable to fetch or parse board";
    return {
      ...identity,
      status: "failed" as const,
      jobCount: null,
      ukJobCount: null,
      techUkJobCount: null,
      error: failure,
    };
  }
}

export async function validateSeedBoards(
  seedData: EmployerSeed[],
  adapters: BoardAdapters,
) {
  const results = [];
  for (const employer of seedData) {
    for (const board of employer.boards) {
      if (board.disabledReason) continue;
      results.push(await validateBoard(employer, board, adapters));
    }
  }
  return results;
}
