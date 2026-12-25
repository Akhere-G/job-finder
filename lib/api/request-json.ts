import * as z from "zod";
import type { FieldDetail } from "./respond";

const REQUEST_TIMEOUT_MS = 30_000;

const failureSchema = z.object({
  error: z.object({
    code: z.string(),
    details: z
      .array(z.object({ field: z.string(), message: z.string() }))
      .optional(),
  }),
});

export type JsonResponse = { ok: boolean; json: unknown; headers: Headers };
export type ApiFailure = { code: string; details: FieldDetail[] };

export async function requestJson(
  path: string,
  init: RequestInit = {},
): Promise<JsonResponse | null> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  const json: unknown = await response.json().catch(() => null);
  return { ok: response.ok, json, headers: response.headers };
}

export function readApiFailure(json: unknown): ApiFailure | null {
  const failure = failureSchema.safeParse(json);
  if (!failure.success) return null;
  const { code, details = [] } = failure.data.error;
  return { code, details };
}
