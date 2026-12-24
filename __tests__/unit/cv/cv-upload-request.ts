import { readCvFixture } from "./cv-test-fixtures";

export const TRUSTED_ORIGIN = "https://buzzscout.example";
export const IMPORT_URL = `${TRUSTED_ORIGIN}/api/cv-imports`;
export const FORWARDED_FOR = "198.51.100.12";

export type FileEntry = {
  bytes: Uint8Array<ArrayBuffer>;
  name: string;
  type: string;
};

export function fileEntry(
  bytes: Uint8Array<ArrayBuffer>,
  name = "cv.pdf",
  type = "application/pdf",
): FileEntry {
  return { bytes, name, type };
}

type UploadOptions = {
  files?: FileEntry[];
  consent?: string | null;
  origin?: string | null;
  contentLength?: string;
  extraFields?: [string, string][];
  extraHeaders?: Record<string, string>;
};

export function cvUploadRequest({
  files = [fileEntry(readCvFixture("text-cv.pdf"))],
  consent = "true",
  origin = TRUSTED_ORIGIN,
  contentLength,
  extraFields = [],
  extraHeaders = {},
}: UploadOptions = {}): Request {
  const form = new FormData();
  for (const file of files) {
    form.append("file", new File([file.bytes], file.name, { type: file.type }));
  }
  if (consent !== null) form.append("consent", consent);
  for (const [name, value] of extraFields) form.append(name, value);

  const headers = new Headers({
    "x-forwarded-for": FORWARDED_FOR,
    ...extraHeaders,
  });
  if (origin !== null) headers.set("origin", origin);
  if (contentLength !== undefined) headers.set("content-length", contentLength);

  return new Request(IMPORT_URL, { method: "POST", headers, body: form });
}
