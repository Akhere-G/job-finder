import { z } from "zod";
import {
  BOARD_FRESHNESS_HOURS,
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DAILY_JOB_LIMIT,
} from "./parse-config";

const POSTGRES_PROTOCOL = /^postgres(ql)?$/;
const NEON_HOST_SUFFIX = ".neon.tech";
const NEON_POOLED_MARKER = "-pooler";

const workerConfigSchema = z.object({
  DATABASE_URL: z
    .url({ protocol: POSTGRES_PROTOCOL })
    .refine(isPooledWhenNeon, {
      message:
        "DATABASE_URL must be the pooled Neon connection string (host contains -pooler)",
    }),
});

const WORKER_FIXED_SETTINGS = {
  BOARD_FRESHNESS_HOURS,
  EMBEDDING_DAILY_JOB_LIMIT,
  EMBEDDING_BATCH_SIZE,
};

export type WorkerConfig = z.infer<typeof workerConfigSchema> &
  typeof WORKER_FIXED_SETTINGS;

function isPooledWhenNeon(url: string): boolean {
  const { hostname } = new URL(url);
  if (!hostname.endsWith(NEON_HOST_SUFFIX)) return true;
  return hostname.includes(NEON_POOLED_MARKER);
}

export function parseWorkerConfig(env: unknown): WorkerConfig {
  const result = workerConfigSchema.safeParse(env);
  if (!result.success) {
    throw new Error(
      `Invalid worker configuration:\n${z.prettifyError(result.error)}`,
    );
  }
  return { DATABASE_URL: result.data.DATABASE_URL, ...WORKER_FIXED_SETTINGS };
}
