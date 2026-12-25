// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { CV_PARSE_TIMEOUT_MS, MAX_CV_TEXT_CHARS } from "@/lib/cv/cv-limits";
import { readCvText } from "@/lib/cv/read-cv-file";
import {
  CANARY,
  corruptPdfBytes,
  readCvFixture,
  type CvFixture,
} from "./cv-test-fixtures";

vi.mock("server-only", () => ({}));

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b-\u001f\u007f]/;
const SPACE_RUN = / {2,}/;
const BLANK_LINE_RUN = /\n[ \t]*\n[ \t]*\n/;
const QUICK_REFUSAL_MS = 2_000;
const TIMEOUT_SLACK_MS = 2_000;
const BOMB_TEST_TIMEOUT_MS = 30_000;

async function readText(fixture: CvFixture) {
  const result = await readCvText(readCvFixture(fixture));
  if (!result.ok) throw new Error(`Expected text, got ${result.code}`);
  return result;
}

describe("readCvText", () => {
  it.each<CvFixture>(["text-cv.pdf", "text-cv.docx"])(
    "returns the normalised text of %s without truncating it",
    async (fixture) => {
      const { text, truncated } = await readText(fixture);

      expect(truncated).toBe(false);
      expect(text).toContain(CANARY);
      expect(text).toContain("Backend Engineer");
      expect(text).toBe(text.trim());
      expect(text).not.toMatch(CONTROL_CHARACTERS);
      expect(text).not.toMatch(SPACE_RUN);
      expect(text).not.toMatch(BLANK_LINE_RUN);
    },
  );

  it("collapses runs of spaces inside a line", async () => {
    const { text } = await readText("text-cv.docx");

    expect(text.startsWith("Senior Backend Engineer")).toBe(true);
  });

  it("cuts a long CV to the character cap and says it was truncated", async () => {
    const { text, truncated } = await readText("long-text-cv.pdf");

    expect(truncated).toBe(true);
    expect(text.length).toBeLessThanOrEqual(MAX_CV_TEXT_CHARS);
    expect(text.length).toBeGreaterThan(MAX_CV_TEXT_CHARS * 0.9);
  });

  it.each<[string, () => Uint8Array, string]>([
    ["a PNG named .pdf", () => readCvFixture("image-named.pdf"), "unsupported"],
    [
      "a ZIP that is not a DOCX",
      () => readCvFixture("not-a-docx.zip"),
      "unsupported",
    ],
    [
      "a password-protected PDF",
      () => readCvFixture("encrypted-cv.pdf"),
      "encrypted",
    ],
    [
      "a password-protected DOCX",
      () => readCvFixture("encrypted-cv.docx"),
      "encrypted",
    ],
    [
      "a password-protected Word file",
      () => readCvFixture("encrypted-word.docx"),
      "encrypted",
    ],
    ["a legacy .doc file", () => readCvFixture("legacy-cv.doc"), "unsupported"],
    [
      "a scanned PDF with no text layer",
      () => readCvFixture("scanned-cv.pdf"),
      "no_text",
    ],
    ["an empty DOCX", () => readCvFixture("empty-cv.docx"), "no_text"],
    [
      "a PDF over the page limit",
      () => readCvFixture("eleven-pages-cv.pdf"),
      "unreadable",
    ],
    [
      "a DOCX over the uncompressed size limit",
      () => readCvFixture("zip-bomb.docx"),
      "unreadable",
    ],
    [
      "a DOCX with broken XML",
      () => readCvFixture("corrupt-cv.docx"),
      "unreadable",
    ],
    ["a corrupt PDF", corruptPdfBytes, "unreadable"],
  ])("refuses %s as %s", async (_case, bytes, code) => {
    await expect(readCvText(bytes())).resolves.toEqual({ ok: false, code });
  });

  it("refuses a DOCX that understates its uncompressed size without inflating it all", async () => {
    const started = performance.now();

    await expect(
      readCvText(readCvFixture("lying-zip-bomb.docx")),
    ).resolves.toEqual({ ok: false, code: "unreadable" });
    expect(performance.now() - started).toBeLessThan(QUICK_REFUSAL_MS);
  });

  it(
    "stops reading a PDF that decompresses to endless text once the parse time runs out",
    async () => {
      const started = performance.now();

      await expect(readCvText(readCvFixture("pdf-bomb.pdf"))).resolves.toEqual({
        ok: false,
        code: "unreadable",
      });
      expect(performance.now() - started).toBeLessThan(
        CV_PARSE_TIMEOUT_MS + TIMEOUT_SLACK_MS,
      );
    },
    BOMB_TEST_TIMEOUT_MS,
  );

  it(
    "still reads a normal CV after a refused bomb",
    async () => {
      await readCvText(readCvFixture("pdf-bomb.pdf"));

      const { text } = await readText("text-cv.pdf");
      expect(text).toContain(CANARY);
    },
    BOMB_TEST_TIMEOUT_MS,
  );
});
