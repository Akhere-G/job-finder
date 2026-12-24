import * as z from "zod";
import type { BoardSnapshot } from "./job-api";
import type { NormalisedJob } from "./job-schema";

export const optionalIsoDate = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .nullable()
  .catch(null);

export const optionalText = z.string().nullable().catch(null);

export function toLocationHints(values: readonly (string | null)[]): string[] {
  const hints = new Set<string>();
  for (const value of values) {
    const hint = value?.trim();
    if (hint) hints.add(hint);
  }
  return [...hints];
}

export function parseBoardJobs<Job>(
  values: unknown[],
  schema: z.ZodType<Job>,
  normalise: (job: Job) => NormalisedJob,
): BoardSnapshot {
  const jobs: NormalisedJob[] = [];
  let complete = true;

  for (const value of values) {
    const result = schema.safeParse(value);
    if (!result.success) {
      complete = false;
      continue;
    }
    jobs.push(normalise(result.data));
  }

  return { complete, jobs };
}
