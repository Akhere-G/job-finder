// @vitest-environment node
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import { createCvImportHandler } from "@/lib/cv/cv-import-route";
import { MAX_CV_BYTES } from "@/lib/cv/cv-limits";
import {
  CANARY,
  corruptPdfBytes,
  readCvFixture,
  type CvFixture,
} from "./cv-test-fixtures";
import {
  cvUploadRequest,
  fileEntry,
  TRUSTED_ORIGIN,
} from "./cv-upload-request";

vi.mock("server-only", () => ({}));

const USER_ID = "0b6f1c2e-5d4a-4f7e-9a1b-3c8d2e4f6a10";
const CONSOLE_METHODS = [
  "log",
  "info",
  "warn",
  "error",
  "debug",
  "trace",
] as const;
const FS_WRITERS = [
  "writeFile",
  "writeFileSync",
  "appendFile",
  "appendFileSync",
  "createWriteStream",
  "write",
  "writeSync",
] as const;
const FS_PROMISE_WRITERS = ["writeFile", "appendFile"] as const;

const CV_FIXTURES: CvFixture[] = [
  "text-cv.pdf",
  "text-cv.docx",
  "long-text-cv.pdf",
  "encrypted-cv.pdf",
  "encrypted-cv.docx",
  "scanned-cv.pdf",
  "empty-cv.docx",
  "eleven-pages-cv.pdf",
  "zip-bomb.docx",
  "corrupt-cv.docx",
  "not-a-docx.zip",
  "image-named.pdf",
  "lying-zip-bomb.docx",
  "encrypted-word.docx",
];

type Handler = ReturnType<typeof createCvImportHandler>;

let outputSpies: MockInstance[] = [];
let writeSpies: MockInstance[] = [];

function capturedOutput(): string {
  const calls: unknown[] = [];
  for (const spy of outputSpies) calls.push(...spy.mock.calls);
  return calls
    .map((call) =>
      Array.isArray(call) ? call.map(String).join(" ") : String(call),
    )
    .join("\n");
}

const SUGGESTION = { roles: [], skills: ["Go"], experiences: [], projects: [] };

function buildHandler(userId: string | null = null): Handler {
  return createCvImportHandler({
    enabled: true,
    trustedOrigin: TRUSTED_ORIGIN,
    getUser: async () =>
      userId ? { id: userId, knownNames: ["Alex Example"] } : null,
    checkLimit: async () => ({ status: "allowed" }),
    extractSuggestion: async () => SUGGESTION,
  });
}

function oversizedCanaryFile(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(MAX_CV_BYTES + 1).fill(0x20);
  bytes.set(new TextEncoder().encode(`%PDF-1.7\n(${CANARY}) Tj\n`));
  return bytes;
}

async function expectNoLeak(responses: Response[]): Promise<void> {
  for (const response of responses) {
    expect(await response.text()).not.toContain(CANARY);
  }
  expect(capturedOutput()).not.toContain(CANARY);
  for (const spy of writeSpies) {
    expect(spy).not.toHaveBeenCalled();
  }
}

describe("CV import privacy", () => {
  beforeEach(() => {
    outputSpies = [];
    for (const method of CONSOLE_METHODS) {
      outputSpies.push(vi.spyOn(console, method).mockImplementation(() => {}));
    }
    outputSpies.push(
      vi.spyOn(process.stdout, "write").mockImplementation(() => true),
      vi.spyOn(process.stderr, "write").mockImplementation(() => true),
    );
    writeSpies = [];
    for (const name of FS_WRITERS) writeSpies.push(vi.spyOn(fs, name));
    for (const name of FS_PROMISE_WRITERS) {
      writeSpies.push(vi.spyOn(fs.promises, name));
    }
    syncBuiltinESMExports();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    syncBuiltinESMExports();
  });

  it("never logs, writes or returns CV text for any fixture, as a guest or signed in", async () => {
    const responses: Response[] = [];
    for (const userId of [null, USER_ID]) {
      const handle = buildHandler(userId);
      for (const fixture of CV_FIXTURES) {
        responses.push(
          await handle(
            cvUploadRequest({ files: [fileEntry(readCvFixture(fixture))] }),
          ),
        );
      }
      responses.push(
        await handle(
          cvUploadRequest({ files: [fileEntry(corruptPdfBytes())] }),
        ),
      );
    }

    await expectNoLeak(responses);
  });

  it("never logs, writes or returns CV text when the request is refused before extraction", async () => {
    const handle = buildHandler();
    const textCv = fileEntry(readCvFixture("text-cv.pdf"));

    const responses = [
      await handle(cvUploadRequest({ files: [textCv], consent: null })),
      await handle(cvUploadRequest({ files: [textCv, textCv] })),
      await handle(
        cvUploadRequest({ files: [fileEntry(oversizedCanaryFile())] }),
      ),
      await handle(
        cvUploadRequest({ files: [], extraFields: [["file", CANARY]] }),
      ),
      await handle(
        cvUploadRequest({
          files: [textCv],
          origin: "https://attacker.example",
        }),
      ),
    ];

    await expectNoLeak(responses);
  });

  it("never logs CV text when extraction fails with the text in the error", async () => {
    const handle = createCvImportHandler({
      enabled: true,
      trustedOrigin: TRUSTED_ORIGIN,
      getUser: async () => null,
      checkLimit: async () => ({ status: "allowed" }),
      extractSuggestion: async (text) => {
        throw new Error(`Model choked on ${text}`);
      },
    });

    const response = await handle(
      cvUploadRequest({ files: [fileEntry(readCvFixture("text-cv.pdf"))] }),
    );

    expect(response.status).toBe(502);
    await expectNoLeak([response]);
  });

  it("logs an unexpected failure without its message", async () => {
    const handle = createCvImportHandler({
      enabled: true,
      trustedOrigin: TRUSTED_ORIGIN,
      getUser: async () => {
        throw new Error(`Session lookup failed for ${CANARY}`);
      },
      checkLimit: async () => ({ status: "allowed" }),
      extractSuggestion: async () => SUGGESTION,
    });

    const response = await handle(cvUploadRequest());

    expect(response.status).toBe(503);
    expect((await response.clone().json()).error.code).toBe(
      "DATABASE_UNAVAILABLE",
    );
    const errorSpy = outputSpies[CONSOLE_METHODS.indexOf("error")];
    expect(errorSpy).toHaveBeenCalledTimes(1);
    await expectNoLeak([response]);
  });
});
