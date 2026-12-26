import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobInsights } from "../../../db/job-insight-schema";
import { JOB_SECTIONS_VERSION } from "../../../lib/domain/job-insight-limits";
import { createBedrockInsightClient } from "../../../lib/insights/bedrock-insight-client";
import { hashDescription } from "../../../lib/jobs/sync-job-insights";
import {
  countPendingInsights,
  extractJobInsightsStage,
} from "../../../lib/workflow/extract-job-insights";
import {
  createFakeBedrockHttp,
  FAKE_CREDENTIALS,
  serviceUnavailableReply,
  type Responder,
} from "../../unit/embeddings/fake-bedrock-http";
import {
  toolReply,
  userTextOf,
} from "../../unit/insights/insight-test-helpers";
import { testFactories } from "../db/factories";
import { emptyTables, endConnection, testDb } from "../db";

const factory = testFactories(testDb);

const NOW = new Date("2026-12-26T05:30:00.000Z");
const RULES_EXTRACTED_AT = new Date("2026-12-26T05:10:00.000Z");
const EARLIER_TODAY = new Date("2026-12-26T01:00:00.000Z");
const DESCRIPTION = "We are hiring. Strong TypeScript and Kubernetes skills.";
const RULES_SKILLS = ["TypeScript"];

type JobOptions = {
  description?: string;
  locationScope?: "uk" | "non_uk";
  closedAt?: Date | null;
  extractor?: "rules" | "nova-micro";
  extractedAt?: Date;
  inputHash?: string;
  sectionsVersion?: number;
};

async function jobWithInsight(options: JobOptions = {}): Promise<string> {
  const description = options.description ?? DESCRIPTION;
  const job = await factory.jobs.create({
    description,
    locationScope: options.locationScope ?? "uk",
    closedAt: options.closedAt ?? null,
  });
  await testDb.insert(jobInsights).values({
    jobId: job.id ?? "",
    requiredSkills: RULES_SKILLS,
    inputHash: options.inputHash ?? hashDescription(description),
    extractor: options.extractor ?? "rules",
    extractedAt: options.extractedAt ?? RULES_EXTRACTED_AT,
    sectionsVersion: options.sectionsVersion ?? 0,
  });
  return job.id ?? "";
}

function modelWith(responder: Responder) {
  const http = createFakeBedrockHttp(responder);
  const model = createBedrockInsightClient({
    requestHandler: http.requestHandler,
    credentials: FAKE_CREDENTIALS,
  });
  return { http, model };
}

function stageDeps(model: ReturnType<typeof modelWith>["model"] | undefined) {
  return { db: testDb, now: () => NOW, model };
}

async function insightOf(jobId: string) {
  const [row] = await testDb
    .select()
    .from(jobInsights)
    .where(eq(jobInsights.jobId, jobId));
  if (!row) throw new Error("Insight not found");
  return row;
}

beforeEach(async () => {
  await emptyTables();
});

afterAll(async () => {
  await endConnection();
});

describe("extractJobInsightsStage", () => {
  it("replaces a rules insight with the model's dictionary-checked answer", async () => {
    const jobId = await jobWithInsight();
    const { http, model } = modelWith(() => toolReply());

    const result = await extractJobInsightsStage(stageDeps(model), {});

    expect(result).toMatchObject({ extracted: 1, outcome: "complete" });
    expect(userTextOf(http.requests[0])).toContain(DESCRIPTION);
    expect(await insightOf(jobId)).toMatchObject({
      requiredSkills: ["TypeScript", "Kubernetes"],
      niceToHaveSkills: ["GraphQL"],
      minYearsRequired: 4,
      seniorityHint: "senior",
      inputHash: hashDescription(DESCRIPTION),
      extractor: "nova-micro",
      extractedAt: NOW,
      responsibilities: ["Build the checkout"],
      benefits: ["25 days holiday"],
      applicationProcess: ["Two interviews"],
      companyValues: ["Customers first"],
      sectionsVersion: JOB_SECTIONS_VERSION,
    });
  });

  it("extracts the sections again for a model row from an older sections version", async () => {
    const jobId = await jobWithInsight({
      extractor: "nova-micro",
      sectionsVersion: JOB_SECTIONS_VERSION - 1,
    });
    const { model } = modelWith(() => toolReply());

    const result = await extractJobInsightsStage(stageDeps(model), {});

    expect(result).toMatchObject({ extracted: 1 });
    expect(await insightOf(jobId)).toMatchObject({
      benefits: ["25 days holiday"],
      sectionsVersion: JOB_SECTIONS_VERSION,
    });
  });

  it("calls no model and keeps the rules insights when the switch says rules", async () => {
    const jobId = await jobWithInsight();

    const result = await extractJobInsightsStage(stageDeps(undefined), {});

    expect(result).toMatchObject({ extracted: 0, outcome: "rules_only" });
    expect(await insightOf(jobId)).toMatchObject({ extractor: "rules" });
  });

  it("stops at the first model failure and leaves the rules insights in place", async () => {
    const first = await jobWithInsight();
    const second = await jobWithInsight();
    const { http, model } = modelWith(() => serviceUnavailableReply());

    const result = await extractJobInsightsStage(stageDeps(model), {});

    expect(result).toMatchObject({ extracted: 0, outcome: "model_failed" });
    expect(http.requests.length).toBeLessThanOrEqual(2);
    for (const jobId of [first, second]) {
      expect(await insightOf(jobId)).toMatchObject({
        extractor: "rules",
        requiredSkills: RULES_SKILLS,
        extractedAt: RULES_EXTRACTED_AT,
      });
    }
  }, 20_000);

  it("keeps the rules insight when one answer fails validation and goes on", async () => {
    const invalid = await jobWithInsight({ description: "Invalid one" });
    const valid = await jobWithInsight();
    const { model } = modelWith((request) =>
      userTextOf(request).includes("Invalid one")
        ? toolReply({ requiredSkills: [] })
        : toolReply(),
    );

    const result = await extractJobInsightsStage(stageDeps(model), {});

    expect(result).toMatchObject({ extracted: 1, invalidOutputs: 1 });
    expect(await insightOf(invalid)).toMatchObject({ extractor: "rules" });
    expect(await insightOf(valid)).toMatchObject({ extractor: "nova-micro" });
  });

  it("counts the open jobs still waiting for model sections", async () => {
    await jobWithInsight();
    await jobWithInsight({ extractor: "nova-micro" });
    await jobWithInsight({
      extractor: "nova-micro",
      sectionsVersion: JOB_SECTIONS_VERSION,
    });
    await jobWithInsight({ closedAt: EARLIER_TODAY });

    expect(await countPendingInsights(testDb)).toBe(2);
  });

  it("skips closed, non-UK, model-extracted and stale rows", async () => {
    await jobWithInsight({ closedAt: EARLIER_TODAY });
    await jobWithInsight({ locationScope: "non_uk" });
    await jobWithInsight({
      extractor: "nova-micro",
      sectionsVersion: JOB_SECTIONS_VERSION,
    });
    const stale = await jobWithInsight({ inputHash: "0".repeat(64) });
    const { http, model } = modelWith(() => toolReply());

    const result = await extractJobInsightsStage(stageDeps(model), {});

    expect(result).toMatchObject({ extracted: 0 });
    expect(http.requests).toHaveLength(0);
    expect(await insightOf(stale)).toMatchObject({ extractor: "rules" });
  });

  it("counts today's model extractions against the daily limit", async () => {
    await jobWithInsight();
    const { http, model } = modelWith(() => toolReply());

    const result = await extractJobInsightsStage(
      { ...stageDeps(model), dailyLimit: 1 },
      {},
    );
    await jobWithInsight({
      extractor: "nova-micro",
      extractedAt: EARLIER_TODAY,
    });
    const second = await extractJobInsightsStage(
      { ...stageDeps(model), dailyLimit: 2 },
      {},
    );

    expect(result).toMatchObject({ extracted: 1 });
    expect(second).toMatchObject({ extracted: 0, outcome: "limit_reached" });
    expect(http.requests).toHaveLength(1);
  });
});
