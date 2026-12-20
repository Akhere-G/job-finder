import { randomUUID } from "node:crypto";
import { authErrorResponse } from "./error-response";

const MAX_AUTH_BODY_BYTES = 8 * 1024;

const BODY_TOO_LARGE = {
  status: 413,
  code: "BODY_TOO_LARGE",
  message: "This request is too large.",
};

async function readWithinLimit(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    size += read.value.byteLength;
    if (size > MAX_AUTH_BODY_BYTES) {
      await reader.cancel();
      return;
    }
    chunks.push(read.value);
  }

  return Buffer.concat(chunks);
}

export async function limitAuthBody(
  request: Request,
): Promise<Request | Response> {
  if (!request.body) return request;

  const body = await readWithinLimit(request.body);
  if (!body) return authErrorResponse(BODY_TOO_LARGE, randomUUID());

  const { url, method, headers } = request;
  return new Request(url, { method, headers, body });
}
