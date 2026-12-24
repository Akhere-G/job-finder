import { inflateRawSync } from "node:zlib";

export type ZipEntry = {
  name: string;
  encrypted: boolean;
  method: number;
  compressedBytes: number;
  uncompressedBytes: number;
  localHeaderOffset: number;
};

const LOCAL_FILE_SIGNATURE = 0x04034b50;
const END_OF_DIRECTORY_SIGNATURE = 0x06054b50;
const DIRECTORY_ENTRY_SIGNATURE = 0x02014b50;
const END_OF_DIRECTORY_BYTES = 22;
const MAX_ARCHIVE_COMMENT_BYTES = 0xffff;
const DIRECTORY_ENTRY_BYTES = 46;
const ENCRYPTED_FLAG = 0x1;
const LOCAL_HEADER_BYTES = 30;
const STORED = 0;
const DEFLATED = 8;

const LOCAL_HEADER = { nameBytes: 26, extraBytes: 28 };

const END_OF_DIRECTORY = { entryCount: 10, directoryOffset: 16 };
const DIRECTORY_ENTRY = {
  flags: 8,
  method: 10,
  compressedBytes: 20,
  uncompressedBytes: 24,
  nameBytes: 28,
  extraBytes: 30,
  commentBytes: 32,
  localHeaderOffset: 42,
};

function isZipArchive(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    viewOf(bytes).getUint32(0, true) === LOCAL_FILE_SIGNATURE
  );
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function findEndOfDirectory(view: DataView): number | null {
  const lastStart = view.byteLength - END_OF_DIRECTORY_BYTES;
  const firstStart = Math.max(0, lastStart - MAX_ARCHIVE_COMMENT_BYTES);
  for (let offset = lastStart; offset >= firstStart; offset--) {
    if (view.getUint32(offset, true) === END_OF_DIRECTORY_SIGNATURE) {
      return offset;
    }
  }
  return null;
}

export function readZipDirectory(bytes: Uint8Array): ZipEntry[] | null {
  if (!isZipArchive(bytes)) return null;

  const view = viewOf(bytes);
  const end = findEndOfDirectory(view);
  if (end === null) return null;

  const entryCount = view.getUint16(end + END_OF_DIRECTORY.entryCount, true);
  let offset = view.getUint32(end + END_OF_DIRECTORY.directoryOffset, true);
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  for (let index = 0; index < entryCount; index++) {
    if (offset + DIRECTORY_ENTRY_BYTES > end) return null;
    if (view.getUint32(offset, true) !== DIRECTORY_ENTRY_SIGNATURE) return null;

    const nameBytes = view.getUint16(offset + DIRECTORY_ENTRY.nameBytes, true);
    const nameStart = offset + DIRECTORY_ENTRY_BYTES;
    if (nameStart + nameBytes > end) return null;

    entries.push({
      name: decoder.decode(bytes.subarray(nameStart, nameStart + nameBytes)),
      encrypted:
        (view.getUint16(offset + DIRECTORY_ENTRY.flags, true) &
          ENCRYPTED_FLAG) !==
        0,
      method: view.getUint16(offset + DIRECTORY_ENTRY.method, true),
      compressedBytes: view.getUint32(
        offset + DIRECTORY_ENTRY.compressedBytes,
        true,
      ),
      uncompressedBytes: view.getUint32(
        offset + DIRECTORY_ENTRY.uncompressedBytes,
        true,
      ),
      localHeaderOffset: view.getUint32(
        offset + DIRECTORY_ENTRY.localHeaderOffset,
        true,
      ),
    });
    offset =
      nameStart +
      nameBytes +
      view.getUint16(offset + DIRECTORY_ENTRY.extraBytes, true) +
      view.getUint16(offset + DIRECTORY_ENTRY.commentBytes, true);
  }
  return entries;
}

function entryData(bytes: Uint8Array, entry: ZipEntry): Uint8Array | null {
  const view = viewOf(bytes);
  const start = entry.localHeaderOffset;
  if (start + LOCAL_HEADER_BYTES > bytes.byteLength) return null;
  if (view.getUint32(start, true) !== LOCAL_FILE_SIGNATURE) return null;

  const dataStart =
    start +
    LOCAL_HEADER_BYTES +
    view.getUint16(start + LOCAL_HEADER.nameBytes, true) +
    view.getUint16(start + LOCAL_HEADER.extraBytes, true);
  const dataEnd = dataStart + entry.compressedBytes;
  if (dataEnd > bytes.byteLength) return null;
  return bytes.subarray(dataStart, dataEnd);
}

function inflatedBytes(data: Uint8Array, entry: ZipEntry, budget: number) {
  if (entry.method === STORED) return data.byteLength;
  if (entry.method !== DEFLATED) return null;
  try {
    return inflateRawSync(data, { maxOutputLength: budget }).byteLength;
  } catch {
    return null;
  }
}

export function inflatesWithin(
  bytes: Uint8Array,
  entries: ZipEntry[],
  maxBytes: number,
): boolean {
  let remaining = maxBytes;
  for (const entry of entries) {
    if (entry.uncompressedBytes > remaining) return false;
    const data = entryData(bytes, entry);
    if (!data) return false;

    const actual = inflatedBytes(data, entry, entry.uncompressedBytes + 1);
    if (actual !== entry.uncompressedBytes) return false;
    remaining -= actual;
  }
  return true;
}
