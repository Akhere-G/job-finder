import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { z } from "zod";
import type { relations } from "@/db/schema";
import { relations as schemaRelations } from "@/db/schema";
import { boardAdapters } from "@/lib/ats/board-adapters";
import type { BoardAdapters } from "@/lib/ats/job-api";
import {
  loadSsmSecrets,
  type SecretReader,
} from "@/lib/config/load-ssm-secrets";
import { parseWorkerConfig } from "@/lib/config/parse-worker-config";
import {
  createBedrockEmbedder,
  type Embedder,
} from "@/lib/embeddings/bedrock-embedder";
import { createPacedEmbedder } from "@/lib/embeddings/paced-embedder";
import {
  createBedrockInsightClient,
  type InsightModelClient,
} from "@/lib/insights/bedrock-insight-client";

const PARAMETER_PREFIX_VARIABLE = "SSM_PARAMETER_PREFIX";
const MAX_POOL_CONNECTIONS = 2;
const SECRET_NAMES = ["DATABASE_URL"];
const SCORING_METHOD_VARIABLE = "MATCHING_SCORING_METHOD";
const DEFAULT_SCORING_METHOD = "hybrid";
const scoringMethodSchema = z.enum(["hybrid", "rules"]);
const INSIGHTS_MODEL_VARIABLE = "JOB_INSIGHTS_MODEL";
const DEFAULT_INSIGHTS_MODEL = "nova-micro";
const insightsModelSchema = z.enum(["nova-micro", "rules"]);

type ScoringMethod = z.infer<typeof scoringMethodSchema>;

export type WorkerRuntime = {
  db: NodePgDatabase<typeof relations> & { $client: Pool };
  adapters: BoardAdapters;
  embedder: Embedder;
  matchingEmbedder: Embedder | undefined;
  insightModel: InsightModelClient | undefined;
  now: () => Date;
};

export type WorkerDatabase = WorkerRuntime["db"];

export function createWorkerDatabase(databaseUrl: string): WorkerDatabase {
  return drizzle({
    connection: { connectionString: databaseUrl, max: MAX_POOL_CONNECTIONS },
    relations: schemaRelations,
  });
}

export function parameterPrefixOf(
  env: Record<string, string | undefined>,
): string {
  const prefix = env[PARAMETER_PREFIX_VARIABLE];
  if (!prefix) {
    throw new Error(`${PARAMETER_PREFIX_VARIABLE} is not set.`);
  }
  return prefix;
}

function scoringMethodOf(
  env: Record<string, string | undefined>,
): ScoringMethod {
  const value = env[SCORING_METHOD_VARIABLE] ?? DEFAULT_SCORING_METHOD;
  const parsed = scoringMethodSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `${SCORING_METHOD_VARIABLE} must be one of ${scoringMethodSchema.options.join(", ")}.`,
    );
  }
  return parsed.data;
}

function usesInsightModel(env: Record<string, string | undefined>): boolean {
  const value = env[INSIGHTS_MODEL_VARIABLE] ?? DEFAULT_INSIGHTS_MODEL;
  const parsed = insightsModelSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `${INSIGHTS_MODEL_VARIABLE} must be one of ${insightsModelSchema.options.join(", ")}.`,
    );
  }
  return parsed.data === "nova-micro";
}

export function cachedLoader<Runtime>(
  create: () => Promise<Runtime>,
): () => Promise<Runtime> {
  let cached: Promise<Runtime> | null = null;

  return function load(): Promise<Runtime> {
    if (cached) return cached;
    const loading = create();
    cached = loading;
    loading.catch(() => {
      if (cached === loading) cached = null;
    });
    return loading;
  };
}

async function createRuntime({
  env,
  secretReader,
}: WorkerRuntimeLoaderOptions): Promise<WorkerRuntime> {
  const prefix = parameterPrefixOf(env);
  const scoringMethod = scoringMethodOf(env);
  const insightModel = usesInsightModel(env)
    ? createBedrockInsightClient()
    : undefined;
  const secrets = await loadSsmSecrets(secretReader, {
    prefix,
    names: SECRET_NAMES,
  });
  const config = parseWorkerConfig(secrets);
  const embedder = createPacedEmbedder(createBedrockEmbedder());
  return {
    db: createWorkerDatabase(config.DATABASE_URL),
    adapters: boardAdapters,
    embedder,
    matchingEmbedder: scoringMethod === "hybrid" ? embedder : undefined,
    insightModel,
    now: () => new Date(),
  };
}

export type WorkerRuntimeLoaderOptions = {
  env: Record<string, string | undefined>;
  secretReader: SecretReader;
};

export function createWorkerRuntimeLoader(
  options: WorkerRuntimeLoaderOptions,
): () => Promise<WorkerRuntime> {
  return cachedLoader(() => createRuntime(options));
}
