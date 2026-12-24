import { readFileSync } from "node:fs";
import { join } from "node:path";

export const CANARY = "CANARY-7f3c";

const FIXTURE_DIRECTORY = join(process.cwd(), "__tests__", "fixtures", "cv");

export type CvFixture =
  | "text-cv.pdf"
  | "encrypted-cv.pdf"
  | "scanned-cv.pdf"
  | "eleven-pages-cv.pdf"
  | "long-text-cv.pdf"
  | "text-cv.docx"
  | "empty-cv.docx"
  | "corrupt-cv.docx"
  | "encrypted-cv.docx"
  | "zip-bomb.docx"
  | "not-a-docx.zip"
  | "image-named.pdf"
  | "lying-zip-bomb.docx"
  | "pdf-bomb.pdf"
  | "encrypted-word.docx"
  | "legacy-cv.doc";

export function readCvFixture(name: CvFixture): Uint8Array<ArrayBuffer> {
  return new Uint8Array(readFileSync(join(FIXTURE_DIRECTORY, name)));
}

export function corruptPdfBytes(): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(
    `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 9 0 R ${CANARY}\nendobj\ntrailer\n<<>>\n%%EOF`,
  );
}
