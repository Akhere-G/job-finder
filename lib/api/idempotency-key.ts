import type { FieldDetail } from "./respond";

export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
const MIN_KEY_LENGTH = 1;
const MAX_KEY_LENGTH = 200;

type IdempotencyKeyResult =
  { ok: true; key: string } | { ok: false; details: FieldDetail[] };

export function parseIdempotencyKey(headers: Headers): IdempotencyKeyResult {
  const key = headers.get(IDEMPOTENCY_KEY_HEADER)?.trim() ?? "";
  if (key.length >= MIN_KEY_LENGTH && key.length <= MAX_KEY_LENGTH) {
    return { ok: true, key };
  }
  return {
    ok: false,
    details: [
      {
        field: IDEMPOTENCY_KEY_HEADER,
        message: `Send an ${IDEMPOTENCY_KEY_HEADER} header of ${MIN_KEY_LENGTH} to ${MAX_KEY_LENGTH} characters.`,
      },
    ],
  };
}
