import { z } from "zod";

export const DIGEST_REQUEST_SCHEMA_VERSION = 2;

export type DigestRequest = {
  schemaVersion: typeof DIGEST_REQUEST_SCHEMA_VERSION;
  matchRunId: string;
};

export const digestRequestSchema = z.strictObject({
  schemaVersion: z.literal(DIGEST_REQUEST_SCHEMA_VERSION),
  matchRunId: z.uuid(),
});

export function digestRequest(matchRunId: string): DigestRequest {
  return { schemaVersion: DIGEST_REQUEST_SCHEMA_VERSION, matchRunId };
}
