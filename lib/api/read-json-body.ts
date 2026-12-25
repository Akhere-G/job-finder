import { readCappedBytes } from "./read-capped-bytes";

export const MAX_BODY_BYTES = 8 * 1024;

type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; code: "INVALID_JSON" | "PAYLOAD_TOO_LARGE" };

export async function readJsonBody(
  request: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<JsonBodyResult> {
  const bytes = await readCappedBytes(request, maxBytes);
  if (bytes === null) return { ok: false, code: "PAYLOAD_TOO_LARGE" };

  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, code: "INVALID_JSON" };
  }
}
