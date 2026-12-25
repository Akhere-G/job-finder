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
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";
import type { CvImportAllowance } from "@/lib/rate-limit";
import {
  CvExtractionError,
  type CvExtractionErrorCode,
} from "./cv-extraction-error";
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

const EXTRACTION_FAILURE_CODES: Record<CvExtractionErrorCode, ApiErrorCode> = {
  throttled: "CV_EXTRACTION_UNAVAILABLE",
  timeout: "CV_EXTRACTION_UNAVAILABLE",
  unavailable: "CV_EXTRACTION_UNAVAILABLE",
  rejected: "CV_EXTRACTION_FAILED",
  invalid_output: "CV_EXTRACTION_FAILED",
};

export type CvImportUser = { id: string; knownNames: readonly string[] };

export type CvImportRouteDeps = {
  enabled: boolean;
  trustedOrigin: string;
  getUser: () => Promise<CvImportUser | null>;
  extractSuggestion: (
    text: string,
    knownNames: readonly string[],
  ) => Promise<CvSuggestion>;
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

function logImportFailed(code: ApiErrorCode, requestId: string): void {
  console.warn(JSON.stringify({ event: "cv_import_failed", requestId, code }));
}

function importFailed(code: ApiErrorCode, requestId: string): Response {
  logImportFailed(code, requestId);
  return errorResponse(code, requestId);
}

async function suggestFromText(
  deps: CvImportRouteDeps,
  text: string,
  user: CvImportUser | null,
  requestId: string,
): Promise<CvSuggestion | ApiErrorCode> {
  try {
    return await deps.extractSuggestion(text, user?.knownNames ?? []);
  } catch (error) {
    if (error instanceof CvExtractionError) {
      return EXTRACTION_FAILURE_CODES[error.code];
    }
    logApiFailure("CV_EXTRACTION_FAILED", requestId, error);
    return "CV_EXTRACTION_FAILED";
  }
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

  let user: CvImportUser | null;
  try {
    user = await deps.getUser();
  } catch (error) {
    logApiFailure("DATABASE_UNAVAILABLE", requestId, error);
    return errorResponse("DATABASE_UNAVAILABLE", requestId);
  }

  const allowance = await deps.checkLimit(
    request.headers.get("x-forwarded-for"),
    user?.id ?? null,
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

  const startedAt = performance.now();
  const result = await readCvText(
    new Uint8Array(await upload.file.arrayBuffer()),
  );
  if (!result.ok) return importFailed(CV_FAILURE_CODES[result.code], requestId);

  const suggestion = await suggestFromText(deps, result.text, user, requestId);
  if (typeof suggestion === "string")
    return importFailed(suggestion, requestId);

  console.info(
    JSON.stringify({
      event: "cv_import_completed",
      requestId,
      fileType: result.fileType,
      truncated: result.truncated,
      roleCount: suggestion.roles.length,
      skillCount: suggestion.skills.length,
      experienceCount: suggestion.experiences.length,
      projectCount: suggestion.projects.length,
      durationMs: Math.round(performance.now() - startedAt),
    }),
  );
  return dataResponse(
    200,
    { suggestion: { ...suggestion, truncated: result.truncated } },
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
