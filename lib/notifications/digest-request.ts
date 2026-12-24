import { z } from "zod";

export const DIGEST_REQUEST_SCHEMA_VERSION = 1;

export type DigestRequest = {
  schemaVersion: typeof DIGEST_REQUEST_SCHEMA_VERSION;
  searchRunId: string;
};

export const digestRequestSchema = z.strictObject({
  schemaVersion: z.literal(DIGEST_REQUEST_SCHEMA_VERSION),
  searchRunId: z.uuid(),
});

export function digestRequest(searchRunId: string): DigestRequest {
  return { schemaVersion: DIGEST_REQUEST_SCHEMA_VERSION, searchRunId };
}
