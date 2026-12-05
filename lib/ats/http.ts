import ky from "ky";

export const REQUEST_TIMEOUT_MS = 10_000;
export const TOTAL_TIMEOUT_MS = 30_000;
export const MAX_RETRIES = 2;
export const RETRY_BASE_DELAY_MS = 1_000;
export const MAX_RETRY_AFTER_MS = 10_000;
export const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

const providerClient = ky.create({
  timeout: REQUEST_TIMEOUT_MS,
  totalTimeout: TOTAL_TIMEOUT_MS,
  maxResponseSize: MAX_RESPONSE_BYTES,
  retry: {
    limit: MAX_RETRIES,
    retryOnTimeout: true,
    maxRetryAfter: MAX_RETRY_AFTER_MS,
    delay: (attemptCount) => RETRY_BASE_DELAY_MS * 2 ** (attemptCount - 1),
    jitter: true,
  },
});

export function fetchJson(url: string): Promise<unknown> {
  return providerClient.get(url).json<unknown>();
}
