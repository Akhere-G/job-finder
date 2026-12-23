import * as z from "zod";

export const BOARD_FRESHNESS_HOURS = 24;
export const SEARCH_DEADLINE_SECONDS = 12;
export const EMBEDDING_DAILY_JOB_LIMIT = 2000;
export const EMBEDDING_BATCH_SIZE = 50;
export const HYBRID_VECTOR_CANDIDATE_LIMIT = 80;
export const HYBRID_TITLE_CANDIDATE_LIMIT = 20;
export const HYBRID_SCORING_VERSION = "hybrid-v1";
export const HYBRID_WEIGHTS = {
  rules: 0.6,
  searchSimilarity: 0.25,
  profileSimilarity: 0.15,
};
const RATE_LIMIT_TIMEOUT_MS = 1000;
const SEARCH_RATE_LIMIT_PER_MINUTE = 20;
const SEARCH_RATE_LIMIT_PER_DAY = 200;
const AUTH_RATE_LIMIT_PER_MINUTE = 60;
const RUN_NOW_RATE_LIMIT_PER_HOUR = 10;
const SECRET_MIN_LENGTH = 32;
const DEFAULT_RATE_LIMIT_TRUSTED_HOPS = 1;
const POSTGRES_PROTOCOL = /^postgres(ql)?$/;
const HTTPS_PROTOCOL = /^https$/;
const HTTP_OR_HTTPS_PROTOCOL = /^https?$/;

const FIXED_SETTINGS = {
  BOARD_FRESHNESS_HOURS,
  SEARCH_DEADLINE_SECONDS,
  RATE_LIMIT_TIMEOUT_MS,
  SEARCH_RATE_LIMIT_PER_MINUTE,
  SEARCH_RATE_LIMIT_PER_DAY,
  AUTH_RATE_LIMIT_PER_MINUTE,
  RUN_NOW_RATE_LIMIT_PER_HOUR,
  EMBEDDING_DAILY_JOB_LIMIT,
  EMBEDDING_BATCH_SIZE,
  HYBRID_VECTOR_CANDIDATE_LIMIT,
  HYBRID_TITLE_CANDIDATE_LIMIT,
  HYBRID_SCORING_VERSION,
  HYBRID_WEIGHTS,
};

const configSchema = z.object({
  DATABASE_URL: z.url({ protocol: POSTGRES_PROTOCOL }),
  RATE_LIMIT_SECRET: z.string().trim().min(SECRET_MIN_LENGTH),
  RATE_LIMIT_TRUSTED_HOPS: z
    .string()
    .trim()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.int().positive())
    .default(DEFAULT_RATE_LIMIT_TRUSTED_HOPS),
  UPSTASH_REDIS_REST_URL: z.url({ protocol: HTTPS_PROTOCOL }),
  UPSTASH_REDIS_REST_TOKEN: z.string().trim().min(1),
  BETTER_AUTH_SECRET: z.string().trim().min(SECRET_MIN_LENGTH),
  BETTER_AUTH_URL: z.url({ protocol: HTTP_OR_HTTPS_PROTOCOL }),
  GOOGLE_CLIENT_ID: z.string().trim().min(1),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1),
  RESEND_API_KEY: z.string().trim().min(1),
  EMAIL_FROM: z.string().trim().min(1),
});

export type Config = z.infer<typeof configSchema> & typeof FIXED_SETTINGS;

export function parseConfig(env: unknown): Config {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return { ...result.data, ...FIXED_SETTINGS };
}
