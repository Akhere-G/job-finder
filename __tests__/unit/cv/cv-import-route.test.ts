// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createCvImportHandler } from "@/lib/cv/cv-import-route";
import { MAX_CV_BYTES, MAX_CV_TEXT_CHARS } from "@/lib/cv/cv-limits";
import {
  CANARY,
  corruptPdfBytes,
  readCvFixture,
  type CvFixture,
} from "./cv-test-fixtures";
import {
  cvUploadRequest,
  fileEntry,
  IMPORT_URL,
  TRUSTED_ORIGIN,
  FORWARDED_FOR,
} from "./cv-upload-request";

vi.mock("server-only", () => ({}));

type HandlerDeps = Parameters<typeof createCvImportHandler>[0];
type Allowance = Awaited<ReturnType<HandlerDeps["checkLimit"]>>;

const USER_ID = "0b6f1c2e-5d4a-4f7e-9a1b-3c8d2e4f6a10";
const SPOOFED_USER_ID = "7e2d9a4c-1f3b-4c6d-8e5a-9b0c1d2e3f40";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RETRY_AFTER_SECONDS = 120;
const MEBIBYTE = 1024 * 1024;

type StreamingRequestInit = RequestInit & { duplex: "half" };

type ErrorBody = {
  error: { code: string; message: string; details?: { field: string }[] };
  meta: { requestId: string };
};
type SuccessBody = {
  data: { characterCount: number; truncated: boolean };
  meta: { requestId: string };
};

function buildHandler(overrides: Partial<HandlerDeps> = {}) {
  const checkLimit = vi.fn<HandlerDeps["checkLimit"]>(
    async (): Promise<Allowance> => ({ status: "allowed" }),
  );
  const getUserId = vi.fn<HandlerDeps["getUserId"]>(async () => null);
  const deps: HandlerDeps = {
    enabled: true,
    trustedOrigin: TRUSTED_ORIGIN,
    getUserId,
    checkLimit,
    ...overrides,
  };
  return { handle: createCvImportHandler(deps), checkLimit, getUserId };
}

async function readEnvelope<Body extends { meta: { requestId: string } }>(
  response: Response,
): Promise<Body> {
  expect(response.headers.get("cache-control")).toBe("no-store");
  const requestId = response.headers.get("x-request-id") ?? "";
  expect(requestId).toMatch(UUID);
  const body: Body = await response.json();
  expect(body.meta.requestId).toBe(requestId);
  return body;
}

async function expectError(
  response: Response,
  status: number,
  code: string,
): Promise<ErrorBody> {
  expect(response.status).toBe(status);
  const body = await readEnvelope<ErrorBody>(response);
  expect(body.error.code).toBe(code);
  return body;
}

function uploadFixture(fixture: CvFixture): Request {
  return cvUploadRequest({ files: [fileEntry(readCvFixture(fixture))] });
}

function streamingRequest(totalBytes: number): Request {
  const chunk = new Uint8Array(MEBIBYTE).fill(0x41);
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close();
        return;
      }
      controller.enqueue(chunk);
      sent += chunk.byteLength;
    },
  });
  const init: StreamingRequestInit = {
    method: "POST",
    headers: {
      origin: TRUSTED_ORIGIN,
      "x-forwarded-for": FORWARDED_FOR,
      "content-type": "multipart/form-data; boundary=cv-boundary",
    },
    body,
    duplex: "half",
  };
  return new Request(IMPORT_URL, init);
}

describe("POST /api/cv-imports", () => {
  it("answers 404 when CV import is turned off, before the origin or the limit", async () => {
    const { handle, checkLimit, getUserId } = buildHandler({ enabled: false });

    const response = await handle(
      cvUploadRequest({ origin: "https://attacker.example" }),
    );

    await expectError(response, 404, "NOT_FOUND");
    expect(checkLimit).not.toHaveBeenCalled();
    expect(getUserId).not.toHaveBeenCalled();
  });

  it.each([
    ["a foreign origin", "https://attacker.example"],
    ["a look-alike origin", "https://buzzscout.example.attacker.example"],
    ["no origin", null],
  ])(
    "refuses %s with 403 before counting the request",
    async (_case, origin) => {
      const { handle, checkLimit } = buildHandler();

      const response = await handle(cvUploadRequest({ origin }));

      await expectError(response, 403, "INVALID_ORIGIN");
      expect(checkLimit).not.toHaveBeenCalled();
    },
  );

  it.each<[string, Allowance, number, string]>([
    [
      "an unreadable client IP",
      { status: "invalid-client" },
      403,
      "INVALID_CLIENT",
    ],
    [
      "an unavailable limiter",
      { status: "unavailable" },
      503,
      "RATE_LIMIT_UNAVAILABLE",
    ],
  ])(
    "maps %s to %i before reading the body",
    async (_case, allowance, status, code) => {
      const { handle } = buildHandler({ checkLimit: async () => allowance });

      const response = await handle(
        cvUploadRequest({ contentLength: String(MAX_CV_BYTES * 2) }),
      );

      await expectError(response, status, code);
    },
  );

  it("answers 429 with Retry-After when the limit is reached, before reading the body", async () => {
    const { handle } = buildHandler({
      checkLimit: async () => ({
        status: "limited",
        retryAfterSeconds: RETRY_AFTER_SECONDS,
      }),
    });

    const response = await handle(
      cvUploadRequest({ contentLength: String(MAX_CV_BYTES * 2) }),
    );

    await expectError(response, 429, "RATE_LIMITED");
    expect(response.headers.get("retry-after")).toBe(
      String(RETRY_AFTER_SECONDS),
    );
  });

  it("keys a guest's limit on the forwarded IP alone, with the response's request ID", async () => {
    const { handle, checkLimit } = buildHandler();

    const response = await handle(uploadFixture("text-cv.pdf"));

    expect(response.status).toBe(200);
    expect(checkLimit).toHaveBeenCalledExactlyOnceWith(
      FORWARDED_FOR,
      null,
      response.headers.get("x-request-id"),
    );
  });

  it("keys a signed-in user's limit on the session user and ignores user IDs sent by the client", async () => {
    const { handle, checkLimit } = buildHandler({
      getUserId: async () => USER_ID,
    });

    const response = await handle(
      cvUploadRequest({
        files: [fileEntry(readCvFixture("text-cv.pdf"))],
        extraFields: [["userId", SPOOFED_USER_ID]],
        extraHeaders: { "x-user-id": SPOOFED_USER_ID },
      }),
    );

    expect(response.status).toBe(200);
    expect(checkLimit).toHaveBeenCalledExactlyOnceWith(
      FORWARDED_FOR,
      USER_ID,
      response.headers.get("x-request-id"),
    );
  });

  it.each<[string, string | null, CvFixture, string, string]>([
    ["a guest's PDF", null, "text-cv.pdf", "cv.pdf", "application/pdf"],
    [
      "a signed-in user's DOCX",
      USER_ID,
      "text-cv.docx",
      "cv.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    [
      "a DOCX named and typed as a PDF",
      null,
      "text-cv.docx",
      "cv.pdf",
      "application/pdf",
    ],
    ["a PDF with no extension or type", null, "text-cv.pdf", "cv", ""],
  ])(
    "reads %s and answers only the character count, never the text",
    async (_case, userId, fixture, name, type) => {
      const { handle } = buildHandler({ getUserId: async () => userId });

      const response = await handle(
        cvUploadRequest({
          files: [fileEntry(readCvFixture(fixture), name, type)],
        }),
      );

      expect(response.status).toBe(200);
      const body = await readEnvelope<SuccessBody>(response);
      expect(body.data).toEqual({
        characterCount: expect.any(Number),
        truncated: false,
      });
      expect(body.data.characterCount).toBeGreaterThan(0);
      expect(JSON.stringify(body)).not.toContain(CANARY);
    },
  );

  it("says a long CV was truncated at the character cap", async () => {
    const { handle } = buildHandler();

    const response = await handle(uploadFixture("long-text-cv.pdf"));

    expect(response.status).toBe(200);
    const body = await readEnvelope<SuccessBody>(response);
    expect(body.data.truncated).toBe(true);
    expect(body.data.characterCount).toBeLessThanOrEqual(MAX_CV_TEXT_CHARS);
  });

  it("gives every response its own request ID", async () => {
    const { handle } = buildHandler();

    const first = await handle(uploadFixture("text-cv.pdf"));
    const second = await handle(uploadFixture("text-cv.pdf"));

    expect(first.headers.get("x-request-id")).not.toBe(
      second.headers.get("x-request-id"),
    );
  });

  it("refuses a declared Content-Length over the cap with 413 before parsing", async () => {
    const { handle } = buildHandler();

    const response = await handle(
      cvUploadRequest({
        files: [fileEntry(readCvFixture("text-cv.pdf"))],
        contentLength: String(MAX_CV_BYTES * 2),
      }),
    );

    await expectError(response, 413, "PAYLOAD_TOO_LARGE");
  });

  it("refuses a streamed body that grows past the cap with 413", async () => {
    const { handle } = buildHandler();

    const response = await handle(
      streamingRequest(MAX_CV_BYTES + 2 * MEBIBYTE),
    );

    await expectError(response, 413, "PAYLOAD_TOO_LARGE");
  });

  it("refuses a file one byte over the cap with 413", async () => {
    const { handle } = buildHandler();
    const oversized = new Uint8Array(MAX_CV_BYTES + 1).fill(0x20);
    oversized.set(new TextEncoder().encode("%PDF-1.7\n"));

    const response = await handle(
      cvUploadRequest({ files: [fileEntry(oversized)] }),
    );

    await expectError(response, 413, "PAYLOAD_TOO_LARGE");
  });

  it.each<[string, () => Request, string]>([
    [
      "a JSON body",
      () =>
        new Request(IMPORT_URL, {
          method: "POST",
          headers: {
            origin: TRUSTED_ORIGIN,
            "x-forwarded-for": FORWARDED_FOR,
            "content-type": "application/json",
          },
          body: JSON.stringify({ file: "cv", consent: "true" }),
        }),
      "file",
    ],
    ["no file", () => cvUploadRequest({ files: [] }), "file"],
    [
      "two files",
      () =>
        cvUploadRequest({
          files: [
            fileEntry(readCvFixture("text-cv.pdf")),
            fileEntry(readCvFixture("text-cv.docx")),
          ],
        }),
      "file",
    ],
    [
      "a file field that is plain text",
      () => cvUploadRequest({ files: [], extraFields: [["file", CANARY]] }),
      "file",
    ],
    [
      "no consent",
      () =>
        cvUploadRequest({
          files: [fileEntry(readCvFixture("text-cv.pdf"))],
          consent: null,
        }),
      "consent",
    ],
    [
      "consent other than the literal true",
      () =>
        cvUploadRequest({
          files: [fileEntry(readCvFixture("text-cv.pdf"))],
          consent: "yes",
        }),
      "consent",
    ],
  ])("refuses %s with 422 on the %s field", async (_case, request, field) => {
    const { handle } = buildHandler();

    const body = await expectError(
      await handle(request()),
      422,
      "INVALID_FIELD",
    );

    expect(body.error.details).toEqual([
      { field, message: expect.any(String) },
    ]);
  });

  it("refuses a multipart body that cannot be parsed with 422", async () => {
    const { handle } = buildHandler();

    const response = await handle(
      new Request(IMPORT_URL, {
        method: "POST",
        headers: {
          origin: TRUSTED_ORIGIN,
          "x-forwarded-for": FORWARDED_FOR,
          "content-type": "multipart/form-data; boundary=cv-boundary",
        },
        body: `--cv-boundary\r\nnot a part ${CANARY}`,
      }),
    );

    await expectError(response, 422, "INVALID_FIELD");
  });

  it.each<[string, () => Uint8Array<ArrayBuffer>, number, string, string]>([
    [
      "a PNG named .pdf",
      () => readCvFixture("image-named.pdf"),
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Upload a PDF or Word (.docx) file.",
    ],
    [
      "a ZIP that is not a DOCX",
      () => readCvFixture("not-a-docx.zip"),
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Upload a PDF or Word (.docx) file.",
    ],
    [
      "a password-protected PDF",
      () => readCvFixture("encrypted-cv.pdf"),
      422,
      "CV_ENCRYPTED",
      "Remove the password from your CV and try again.",
    ],
    [
      "a password-protected DOCX",
      () => readCvFixture("encrypted-cv.docx"),
      422,
      "CV_ENCRYPTED",
      "Remove the password from your CV and try again.",
    ],
    [
      "a password-protected Word file",
      () => readCvFixture("encrypted-word.docx"),
      422,
      "CV_ENCRYPTED",
      "Remove the password from your CV and try again.",
    ],
    [
      "a scanned PDF",
      () => readCvFixture("scanned-cv.pdf"),
      422,
      "CV_NO_TEXT",
      "We couldn't find any text in your CV. If it is a scan, upload a version with selectable text.",
    ],
    [
      "an empty DOCX",
      () => readCvFixture("empty-cv.docx"),
      422,
      "CV_NO_TEXT",
      "We couldn't find any text in your CV. If it is a scan, upload a version with selectable text.",
    ],
    [
      "a PDF over the page limit",
      () => readCvFixture("eleven-pages-cv.pdf"),
      422,
      "CV_UNREADABLE",
      "We couldn't read that file. Try saving it again as a PDF or .docx.",
    ],
    [
      "a ZIP bomb",
      () => readCvFixture("zip-bomb.docx"),
      422,
      "CV_UNREADABLE",
      "We couldn't read that file. Try saving it again as a PDF or .docx.",
    ],
    [
      "a DOCX with broken XML",
      () => readCvFixture("corrupt-cv.docx"),
      422,
      "CV_UNREADABLE",
      "We couldn't read that file. Try saving it again as a PDF or .docx.",
    ],
    [
      "a corrupt PDF",
      corruptPdfBytes,
      422,
      "CV_UNREADABLE",
      "We couldn't read that file. Try saving it again as a PDF or .docx.",
    ],
  ])(
    "answers %s with %i %s and plain copy",
    async (_case, bytes, status, code, message) => {
      const { handle } = buildHandler();

      const response = await handle(
        cvUploadRequest({ files: [fileEntry(bytes())] }),
      );

      const body = await expectError(response, status, code);
      expect(body.error.message).toBe(message);
    },
  );
});
