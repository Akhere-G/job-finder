export { EMBEDDING_DIMENSIONS } from "@/db/embedding-schema";

export const EMBEDDING_MODEL_ID = "amazon.titan-embed-text-v2:0";
export const EMBEDDING_REGION = "eu-west-2";
export const EMBEDDING_REQUEST_TIMEOUT_MS = 10_000;
export const EMBEDDING_MAX_RETRIES = 2;
export const EMBEDDING_MAX_CONCURRENCY = 4;

const MS_PER_MINUTE = 60_000;
export const EMBEDDING_REQUESTS_PER_MINUTE = 50;
export const EMBEDDING_REQUEST_INTERVAL_MS = Math.ceil(
  MS_PER_MINUTE / EMBEDDING_REQUESTS_PER_MINUTE,
);
