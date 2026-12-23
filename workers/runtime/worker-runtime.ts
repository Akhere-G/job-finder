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

type WorkerRuntimeLoaderOptions = {
  env: Record<string, string | undefined>;
  secretReader: SecretReader;
};

async function createRuntime({
  env,
  secretReader,
}: WorkerRuntimeLoaderOptions): Promise<WorkerRuntime> {
  const prefix = env[PARAMETER_PREFIX_VARIABLE];
  if (!prefix) {
    throw new Error(`${PARAMETER_PREFIX_VARIABLE} is not set.`);
  }
  const secrets = await loadSsmSecrets(secretReader, {
    prefix,
    names: SECRET_NAMES,
  });
  const config = parseWorkerConfig(secrets);
  return {
    db: drizzle({
      connection: {
        connectionString: config.DATABASE_URL,
        max: MAX_POOL_CONNECTIONS,
      },
      relations: schemaRelations,
    }),
    adapters: boardAdapters,
    embedder: createPacedEmbedder(createBedrockEmbedder()),
    now: () => new Date(),
  };
}

export function createWorkerRuntimeLoader(
  options: WorkerRuntimeLoaderOptions,
): () => Promise<WorkerRuntime> {
  let cached: Promise<WorkerRuntime> | null = null;

  return function loadRuntime(): Promise<WorkerRuntime> {
    if (cached) return cached;
    const loading = createRuntime(options);
    cached = loading;
    loading.catch(() => {
      if (cached === loading) cached = null;
    });
    return loading;
  };
}
