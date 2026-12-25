import "server-only";
import mammoth from "mammoth";
import { MAX_DOCX_UNCOMPRESSED_BYTES } from "./cv-limits";
import {
  detectCvType,
  isEncryptedOfficeFile,
  type CvType,
} from "./detect-cv-type";
import { normaliseCvText, type CvText } from "./normalise-cv-text";
import { readPdfText } from "./read-pdf-text";
import { inflatesWithin, readZipDirectory } from "./zip-directory";

export type CvReadFailure =
  "unsupported" | "encrypted" | "no_text" | "unreadable";

export type CvReadResult =
  (CvText & { fileType: CvType }) | { ok: false; code: CvReadFailure };

type RawText = { ok: true; text: string } | { ok: false; code: CvReadFailure };

function failure(code: CvReadFailure): { ok: false; code: CvReadFailure } {
  return { ok: false, code };
}

function checkDocxArchive(bytes: Uint8Array): CvReadFailure | null {
  const entries = readZipDirectory(bytes);
  if (!entries) return "unreadable";

  if (entries.some((entry) => entry.encrypted)) return "encrypted";
  return inflatesWithin(bytes, entries, MAX_DOCX_UNCOMPRESSED_BYTES)
    ? null
    : "unreadable";
}

async function readDocxText(bytes: Uint8Array): Promise<RawText> {
  const refusal = checkDocxArchive(bytes);
  if (refusal) return failure(refusal);

  try {
    const buffer = Buffer.from(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    );
    const result = await mammoth.extractRawText({ buffer });
    if (result.messages.some((message) => message.type === "error")) {
      return failure("unreadable");
    }
    return { ok: true, text: result.value };
  } catch {
    return failure("unreadable");
  }
}

export async function readCvText(bytes: Uint8Array): Promise<CvReadResult> {
  if (isEncryptedOfficeFile(bytes)) return failure("encrypted");
  const type = detectCvType(bytes);
  if (!type) return failure("unsupported");

  const raw =
    type === "pdf" ? await readPdfText(bytes) : await readDocxText(bytes);
  if (!raw.ok) return raw;
  const text = normaliseCvText(raw.text);
  return text ? { ...text, fileType: type } : failure("no_text");
}
