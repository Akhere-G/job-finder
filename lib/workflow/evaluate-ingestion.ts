import { z } from "zod";
import { providerEnum } from "@/db/enums";
import { idSchema } from "./workflow-input";

const PROVIDERS = providerEnum.enumValues;
const HALF_OF_BOARDS_DIVISOR = 2;

const jobCountSchema = z.number().int().nonnegative();

const boardResultSchema = z.object({
  boardId: idSchema,
  outcome: z.enum(["refreshed", "skipped", "failed", "lease_lost"]),
  jobsUpserted: jobCountSchema,
  jobsClosed: jobCountSchema,
  jobsFiltered: jobCountSchema,
  jobsDeleted: jobCountSchema,
});

const inputSchema = z.object({
  results: z.array(z.array(boardResultSchema)).length(PROVIDERS.length),
});

export const ingestionEvaluationSchema = z.object({
  majorOutage: z.boolean(),
  totalBoards: z.number().int().nonnegative(),
  failedBoards: z.number().int().nonnegative(),
  failedProviders: z.array(z.enum(PROVIDERS)),
  jobsFiltered: jobCountSchema,
  jobsDeleted: jobCountSchema,
});

export type IngestionEvaluation = z.infer<typeof ingestionEvaluationSchema>;

type BoardResult = z.infer<typeof boardResultSchema>;

function countFailed(results: BoardResult[]): number {
  return results.filter(({ outcome }) => outcome === "failed").length;
}

export function evaluateIngestion(input: unknown): IngestionEvaluation {
  const { results } = inputSchema.parse(input);

  let totalBoards = 0;
  let failedBoards = 0;
  let jobsFiltered = 0;
  let jobsDeleted = 0;
  const failedProviders: IngestionEvaluation["failedProviders"] = [];
  PROVIDERS.forEach((provider, index) => {
    const providerResults = results[index];
    const providerFailures = countFailed(providerResults);
    totalBoards += providerResults.length;
    failedBoards += providerFailures;
    for (const result of providerResults) {
      jobsFiltered += result.jobsFiltered;
      jobsDeleted += result.jobsDeleted;
    }
    if (
      providerResults.length > 0 &&
      providerFailures === providerResults.length
    ) {
      failedProviders.push(provider);
    }
  });

  const majorOutage =
    failedProviders.length > 0 ||
    (totalBoards > 0 && failedBoards * HALF_OF_BOARDS_DIVISOR >= totalBoards);
  const evaluation = {
    majorOutage,
    totalBoards,
    failedBoards,
    failedProviders,
    jobsFiltered,
    jobsDeleted,
  };
  if (majorOutage) {
    console.error(
      JSON.stringify({
        event: "major_outage",
        totalBoards,
        failedBoards,
        failedProviders,
      }),
    );
  }
  return evaluation;
}
