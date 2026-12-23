import * as z from "zod";
import jobsFixture from "../../fixtures/ranking-evaluation/jobs.json";
import searchesFixture from "../../fixtures/ranking-evaluation/searches.json";
import { classifyLocation } from "../../../lib/domain/classify-location";
import { embedPendingJobs } from "../../../lib/embeddings/embed-pending-jobs";
import type { Embedder } from "../../../lib/embeddings/bedrock-embedder";
import { labelledSearchSetSchema } from "../../../lib/evaluation/labelled-search-schema";
import { testDb } from "../db";
import { createFreshBoard, createJob } from "../db/search-run-fixtures";

export const EVALUATION_NOW = new Date("2026-12-22T12:00:00.000Z");

const fixtureJobSchema = z.object({
  externalSource: z.enum(["greenhouse", "lever", "ashby"]),
  externalId: z.string(),
  title: z.string(),
  locationText: z.string(),
  workMode: z.enum(["remote", "hybrid", "in_office", "unspecified"]),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "unknown"]),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  description: z.string(),
});

const fixtureJobs = z
  .object({ jobs: z.array(fixtureJobSchema) })
  .parse(jobsFixture).jobs;

export const labelledSearches =
  labelledSearchSetSchema.parse(searchesFixture).searches;

export async function seedEmbeddedEvaluationJobs(
  embedder: Embedder,
): Promise<void> {
  const board = await createFreshBoard();
  for (const job of fixtureJobs) {
    const { scope, places } = classifyLocation(job.locationText);
    const hasSalary = job.salaryMin !== null && job.salaryMax !== null;
    await createJob(board.id, {
      externalSource: job.externalSource,
      externalId: job.externalId,
      title: job.title,
      locationText: job.locationText,
      locationScope: scope,
      locationPlaces: places,
      workMode: job.workMode,
      seniority: job.seniority,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: hasSalary ? "GBP" : null,
      salaryPeriod: hasSalary ? "year" : null,
      description: job.description,
    });
  }

  const result = await embedPendingJobs(
    { db: testDb, embedder, now: EVALUATION_NOW },
    { limit: fixtureJobs.length },
  );
  if (result.embedded !== fixtureJobs.length || result.failed) {
    throw new Error("The evaluation jobs were not all embedded");
  }
}
