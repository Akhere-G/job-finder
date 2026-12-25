import * as z from "zod";
import type {
  RulesScoringVersion,
  RulesV2Weights,
} from "@/lib/domain/scoring/scoring-types";

export const BOARD_FRESHNESS_HOURS = 24;
export const SEARCH_DEADLINE_SECONDS = 12;
export const SEARCH_MAX_PAGES = 25;
export const EMBEDDING_DAILY_JOB_LIMIT = 2000;
export const EMBEDDING_BATCH_SIZE = 50;
export const JOB_INSIGHT_DAILY_LIMIT = 1000;
export const JOB_INSIGHT_BATCH_SIZE = 25;
export const HYBRID_VECTOR_CANDIDATE_LIMIT = 80;
export const HYBRID_TITLE_CANDIDATE_LIMIT = 20;
export const ACTIVE_RULES_SCORING_VERSION: RulesScoringVersion = "rules-v1.1";
export const HYBRID_WEIGHTS = {
  rules: 0.6,
  searchSimilarity: 0.25,
  profileSimilarity: 0.15,
};
export const RULES_V2_WEIGHTS: RulesV2Weights = {
  exactTitle: 30,
  familyTitle: 18,
  seniorityFit: 15,
  seniorityNear: 6,
  seniorityFarBelowPenalty: 25,
  seniorityAbovePenalty: 12,
  skillInTitle: 8,
  skillInRequirements: 6,
  skillInDescription: 3,
  maxSkills: 24,
  salaryMeets: 10,
  salaryNear: 4,
  workMode: 8,
  location: 15,
  partialLocation: 8,
  recentWeek: 6,
  recentMonth: 3,
  missingInformationPenalty: 6,
};
const RATE_LIMIT_TIMEOUT_MS = 1000;
const SEARCH_RATE_LIMIT_PER_MINUTE = 20;
const SEARCH_RATE_LIMIT_PER_DAY = 200;
const AUTH_RATE_LIMIT_PER_MINUTE = 60;
const RUN_NOW_RATE_LIMIT_PER_HOUR = 10;
const CV_IMPORT_RATE_LIMIT_PER_HOUR = 5;
const CV_IMPORT_USER_RATE_LIMIT_PER_DAY = 20;
const SECRET_MIN_LENGTH = 32;
const DEFAULT_RATE_LIMIT_TRUSTED_HOPS = 1;
const POSTGRES_PROTOCOL = /^postgres(ql)?$/;
const HTTPS_PROTOCOL = /^https$/;
const HTTP_OR_HTTPS_PROTOCOL = /^https?$/;
const SQS_QUEUE_URL =
  /^https:\/\/sqs\.[a-z0-9-]+\.amazonaws\.com\/\d{12}\/[A-Za-z0-9_-]+$/;
const IAM_ROLE_ARN = /^arn:aws:iam::\d{12}:role\/[A-Za-z0-9+=,.@_\/-]+$/;
const QUEUE_SETTINGS_TOGETHER =
  "Set SEARCH_RUN_QUEUE_URL and SEARCH_RUN_DISPATCH_ROLE_ARN together, or neither.";

const FIXED_SETTINGS = {
  BOARD_FRESHNESS_HOURS,
  SEARCH_DEADLINE_SECONDS,
  RATE_LIMIT_TIMEOUT_MS,
  SEARCH_RATE_LIMIT_PER_MINUTE,
  SEARCH_RATE_LIMIT_PER_DAY,
  AUTH_RATE_LIMIT_PER_MINUTE,
  RUN_NOW_RATE_LIMIT_PER_HOUR,
  CV_IMPORT_RATE_LIMIT_PER_HOUR,
  CV_IMPORT_USER_RATE_LIMIT_PER_DAY,
  EMBEDDING_DAILY_JOB_LIMIT,
  EMBEDDING_BATCH_SIZE,
  HYBRID_VECTOR_CANDIDATE_LIMIT,
  HYBRID_TITLE_CANDIDATE_LIMIT,
  ACTIVE_RULES_SCORING_VERSION,
  HYBRID_WEIGHTS,
  RULES_V2_WEIGHTS,
};

const configSchema = z
  .object({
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
    UNSUBSCRIBE_SECRET: z.string().trim().min(SECRET_MIN_LENGTH),
    SEARCH_RUN_QUEUE_URL: z.string().trim().regex(SQS_QUEUE_URL).optional(),
    SEARCH_RUN_DISPATCH_ROLE_ARN: z
      .string()
      .trim()
      .regex(IAM_ROLE_ARN)
      .optional(),
    CV_BEDROCK_ROLE_ARN: z.string().trim().regex(IAM_ROLE_ARN).optional(),
    CV_IMPORT_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    CHECK_INS_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
  })
  .superRefine((config, context) => {
    const hasQueue = config.SEARCH_RUN_QUEUE_URL !== undefined;
    const hasRole = config.SEARCH_RUN_DISPATCH_ROLE_ARN !== undefined;
    if (hasQueue === hasRole) return;
    context.addIssue({
      code: "custom",
      path: [
        hasQueue ? "SEARCH_RUN_DISPATCH_ROLE_ARN" : "SEARCH_RUN_QUEUE_URL",
      ],
      message: QUEUE_SETTINGS_TOGETHER,
    });
  });

export type Config = z.infer<typeof configSchema> & typeof FIXED_SETTINGS;

export function parseConfig(env: unknown): Config {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return { ...result.data, ...FIXED_SETTINGS };
}
