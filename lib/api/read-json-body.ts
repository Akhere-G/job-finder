export const MAX_BODY_BYTES = 8 * 1024;

type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; code: "INVALID_JSON" | "PAYLOAD_TOO_LARGE" };

async function readCappedText(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  if (!request.body) return "";

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytesRead = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytesRead += value.byteLength;
    if (bytesRead > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function readJsonBody(
  request: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<JsonBodyResult> {
  const text = await readCappedText(request, maxBytes);
  if (text === null) return { ok: false, code: "PAYLOAD_TOO_LARGE" };

  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, code: "INVALID_JSON" };
  }
}
