import { readZipDirectory } from "./zip-directory";

export type CvType = "pdf" | "docx";

const PDF_SIGNATURE = new TextEncoder().encode("%PDF-");
const DOCX_REQUIRED_ENTRIES = ["word/document.xml", "[Content_Types].xml"];
const COMPOUND_FILE_SIGNATURE = Uint8Array.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
]);
const ENCRYPTION_STREAM_NAME = Buffer.from("EncryptionInfo", "utf16le");

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.byteLength < prefix.byteLength) return false;
  for (let index = 0; index < prefix.byteLength; index++) {
    if (bytes[index] !== prefix[index]) return false;
  }
  return true;
}

function isDocx(bytes: Uint8Array): boolean {
  const entries = readZipDirectory(bytes);
  if (!entries) return false;

  const names = new Set<string>();
  for (const entry of entries) names.add(entry.name);
  return DOCX_REQUIRED_ENTRIES.every((name) => names.has(name));
}

export function isEncryptedOfficeFile(bytes: Uint8Array): boolean {
  return (
    startsWith(bytes, COMPOUND_FILE_SIGNATURE) &&
    Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes(
      ENCRYPTION_STREAM_NAME,
    )
  );
}

export function detectCvType(bytes: Uint8Array): CvType | null {
  if (startsWith(bytes, PDF_SIGNATURE)) return "pdf";
  if (isDocx(bytes)) return "docx";
  return null;
}
