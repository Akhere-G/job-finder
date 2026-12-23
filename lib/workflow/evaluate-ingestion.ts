import { z } from "zod";
import { providerEnum } from "@/db/enums";
import { idSchema } from "./workflow-input";

const PROVIDERS = providerEnum.enumValues;
const HALF_OF_BOARDS_DIVISOR = 2;

const boardResultSchema = z.object({
  boardId: idSchema,
  outcome: z.enum(["refreshed", "skipped", "failed", "lease_lost"]),
  jobsUpserted: z.number().int().nonnegative(),
  jobsClosed: z.number().int().nonnegative(),
});

const inputSchema = z.object({
  results: z.array(z.array(boardResultSchema)).length(PROVIDERS.length),
});

export const ingestionEvaluationSchema = z.object({
  majorOutage: z.boolean(),
  totalBoards: z.number().int().nonnegative(),
  failedBoards: z.number().int().nonnegative(),
  failedProviders: z.array(z.enum(PROVIDERS)),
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
  const failedProviders: IngestionEvaluation["failedProviders"] = [];
  PROVIDERS.forEach((provider, index) => {
    const providerResults = results[index];
    const providerFailures = countFailed(providerResults);
    totalBoards += providerResults.length;
    failedBoards += providerFailures;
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
