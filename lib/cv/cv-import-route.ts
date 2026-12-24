import "server-only";
import { randomUUID } from "node:crypto";
import { logApiFailure } from "@/lib/api/log-failure";
import { readCappedBytes } from "@/lib/api/read-capped-bytes";
import {
  dataResponse,
  errorResponse,
  rateLimitedResponse,
  type ApiErrorCode,
} from "@/lib/api/respond";
import type { CvImportAllowance } from "@/lib/rate-limit";
import { MAX_CV_BYTES } from "./cv-limits";
import { readCvText, type CvReadFailure } from "./read-cv-file";

const MULTIPART_OVERHEAD_BYTES = 64 * 1024;
const MAX_REQUEST_BYTES = MAX_CV_BYTES + MULTIPART_OVERHEAD_BYTES;
const MULTIPART_CONTENT_TYPE = "multipart/form-data";
const CONSENT_GIVEN = "true";
const FILE_MESSAGE = "Choose one PDF or Word (.docx) file.";
const CONSENT_MESSAGE = "Confirm that you understand how your CV is read.";

const CV_FAILURE_CODES: Record<CvReadFailure, ApiErrorCode> = {
  unsupported: "UNSUPPORTED_MEDIA_TYPE",
  encrypted: "CV_ENCRYPTED",
  no_text: "CV_NO_TEXT",
  unreadable: "CV_UNREADABLE",
};

export type CvImportRouteDeps = {
  enabled: boolean;
  trustedOrigin: string;
  getUserId: () => Promise<string | null>;
  checkLimit: (
    forwardedFor: string | null,
    userId: string | null,
    requestId: string,
  ) => Promise<CvImportAllowance>;
};

type CvUpload = { ok: true; file: File } | { ok: false; response: Response };

function fieldError(
  field: "file" | "consent",
  message: string,
  requestId: string,
): CvUpload {
  return {
    ok: false,
    response: errorResponse("INVALID_FIELD", requestId, [{ field, message }]),
  };
}

function declaresTooManyBytes(request: Request): boolean {
  const declared = Number(request.headers.get("content-length"));
  return Number.isFinite(declared) && declared > MAX_REQUEST_BYTES;
}

async function parseForm(
  bytes: Uint8Array<ArrayBuffer>,
  contentType: string,
): Promise<FormData | null> {
  if (!contentType.toLowerCase().startsWith(MULTIPART_CONTENT_TYPE)) {
    return null;
  }
  try {
    return await new Response(bytes, {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    return null;
  }
}

async function readUpload(
  request: Request,
  requestId: string,
): Promise<CvUpload> {
  const tooLarge = {
    ok: false as const,
    response: errorResponse("PAYLOAD_TOO_LARGE", requestId),
  };
  if (declaresTooManyBytes(request)) return tooLarge;

  const bytes = await readCappedBytes(request, MAX_REQUEST_BYTES);
  if (bytes === null) return tooLarge;

  const form = await parseForm(
    new Uint8Array(bytes),
    request.headers.get("content-type") ?? "",
  );
  if (!form) return fieldError("file", FILE_MESSAGE, requestId);

  const files = form.getAll("file");
  const [file] = files;
  if (files.length !== 1 || !(file instanceof File)) {
    return fieldError("file", FILE_MESSAGE, requestId);
  }
  if (form.get("consent") !== CONSENT_GIVEN) {
    return fieldError("consent", CONSENT_MESSAGE, requestId);
  }
  if (file.size > MAX_CV_BYTES) return tooLarge;
  return { ok: true, file };
}

async function importCv(
  deps: CvImportRouteDeps,
  request: Request,
  requestId: string,
): Promise<Response> {
  if (!deps.enabled) return errorResponse("NOT_FOUND", requestId);
  if (request.headers.get("origin") !== deps.trustedOrigin) {
    return errorResponse("INVALID_ORIGIN", requestId);
  }

  let userId: string | null;
  try {
    userId = await deps.getUserId();
  } catch (error) {
    logApiFailure("DATABASE_UNAVAILABLE", requestId, error);
    return errorResponse("DATABASE_UNAVAILABLE", requestId);
  }

  const allowance = await deps.checkLimit(
    request.headers.get("x-forwarded-for"),
    userId,
    requestId,
  );
  if (allowance.status === "invalid-client") {
    return errorResponse("INVALID_CLIENT", requestId);
  }
  if (allowance.status === "unavailable") {
    return errorResponse("RATE_LIMIT_UNAVAILABLE", requestId);
  }
  if (allowance.status === "limited") {
    return rateLimitedResponse(requestId, allowance.retryAfterSeconds);
  }

  const upload = await readUpload(request, requestId);
  if (!upload.ok) return upload.response;

  const result = await readCvText(
    new Uint8Array(await upload.file.arrayBuffer()),
  );
  if (!result.ok)
    return errorResponse(CV_FAILURE_CODES[result.code], requestId);
  return dataResponse(
    200,
    { characterCount: result.text.length, truncated: result.truncated },
    requestId,
  );
}

export function createCvImportHandler(
  deps: CvImportRouteDeps,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const requestId = randomUUID();
    try {
      return await importCv(deps, request, requestId);
    } catch (error) {
      logApiFailure("CV_UNREADABLE", requestId, error);
      return errorResponse("CV_UNREADABLE", requestId);
    }
  };
}
