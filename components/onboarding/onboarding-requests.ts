import * as z from "zod";
import { IDEMPOTENCY_KEY_HEADER } from "@/lib/api/idempotency-key";
import { readApiFailure, requestJson } from "@/lib/api/request-json";
import type { FieldDetail } from "@/lib/api/respond";

const createdSchema = z.object({
  data: z.object({ savedSearch: z.object({ id: z.string() }) }),
});

export type RequestOutcome =
  | { kind: "created"; searchId: string }
  | { kind: "rejected"; code: string; details: FieldDetail[] }
  | { kind: "unavailable" };

async function post(
  path: string,
  idempotencyKey: string,
  body: unknown,
): Promise<RequestOutcome> {
  const response = await requestJson(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      [IDEMPOTENCY_KEY_HEADER]: idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  if (!response) return { kind: "unavailable" };

  const created = createdSchema.safeParse(response.json);
  if (response.ok && created.success) {
    return { kind: "created", searchId: created.data.data.savedSearch.id };
  }
  const failure = readApiFailure(response.json);
  return failure ? { kind: "rejected", ...failure } : { kind: "unavailable" };
}

export function postOnboarding(
  idempotencyKey: string,
  body: unknown,
): Promise<RequestOutcome> {
  return post("/api/onboarding", idempotencyKey, body);
}

export function postSavedSearch(
  idempotencyKey: string,
  body: unknown,
): Promise<RequestOutcome> {
  return post("/api/saved-searches", idempotencyKey, body);
}
