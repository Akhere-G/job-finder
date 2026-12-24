import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
} from "node:crypto";

const TOKEN_VERSION = 1;
const CIPHER = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const UUID_BYTES = 16;
const VERSION_BYTES = 1;
const TOKEN_BYTES = VERSION_BYTES + IV_BYTES + UUID_BYTES + TAG_BYTES;
const KEY_PURPOSE = "buzzscout unsubscribe token v1";
const IV_PURPOSE = "buzzscout unsubscribe iv v1";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function derivedKey(secret: string, purpose: string): Buffer {
  return Buffer.from(
    hkdfSync("sha256", secret, Buffer.alloc(0), purpose, KEY_BYTES),
  );
}

function tokenKey(secret: string): Buffer {
  return derivedKey(secret, KEY_PURPOSE);
}

function syntheticIv(secret: string, plaintext: Buffer): Buffer {
  return createHmac("sha256", derivedKey(secret, IV_PURPOSE))
    .update(plaintext)
    .digest()
    .subarray(0, IV_BYTES);
}

function uuidToBytes(uuid: string): Buffer {
  const normalised = uuid.toLowerCase();
  if (!UUID_PATTERN.test(normalised)) throw new Error("Expected a UUID");
  return Buffer.from(normalised.replaceAll("-", ""), "hex");
}

function bytesToUuid(bytes: Buffer): string {
  const hex = bytes.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export function createUnsubscribeToken(
  secret: string,
  savedSearchId: string,
): string {
  const plaintext = uuidToBytes(savedSearchId);
  const iv = syntheticIv(secret, plaintext);
  const cipher = createCipheriv(CIPHER, tokenKey(secret), iv);
  const version = Buffer.from([TOKEN_VERSION]);
  cipher.setAAD(version);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([version, iv, encrypted, cipher.getAuthTag()]).toString(
    "base64url",
  );
}

export function readUnsubscribeToken(
  secret: string,
  token: string,
): string | null {
  const bytes = Buffer.from(token, "base64url");
  if (bytes.length !== TOKEN_BYTES || bytes[0] !== TOKEN_VERSION) return null;
  const version = bytes.subarray(0, VERSION_BYTES);
  const iv = bytes.subarray(VERSION_BYTES, VERSION_BYTES + IV_BYTES);
  const encrypted = bytes.subarray(
    VERSION_BYTES + IV_BYTES,
    TOKEN_BYTES - TAG_BYTES,
  );
  const tag = bytes.subarray(TOKEN_BYTES - TAG_BYTES);
  try {
    const decipher = createDecipheriv(CIPHER, tokenKey(secret), iv);
    decipher.setAAD(version);
    decipher.setAuthTag(tag);
    return bytesToUuid(
      Buffer.concat([decipher.update(encrypted), decipher.final()]),
    );
  } catch {
    return null;
  }
}
