import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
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

const PARAMETER_PREFIX_VARIABLE = "SSM_PARAMETER_PREFIX";
const MAX_POOL_CONNECTIONS = 2;
const SECRET_NAMES = ["DATABASE_URL"];

export type WorkerRuntime = {
  db: NodePgDatabase<typeof relations> & { $client: Pool };
  adapters: BoardAdapters;
  embedder: Embedder;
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
  const secrets = await loadSsmSecrets(secretReader, {
    prefix,
    names: SECRET_NAMES,
  });
  const config = parseWorkerConfig(secrets);
  return {
    db: createWorkerDatabase(config.DATABASE_URL),
    adapters: boardAdapters,
    embedder: createPacedEmbedder(createBedrockEmbedder()),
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
