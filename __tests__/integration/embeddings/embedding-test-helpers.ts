import { sql } from "drizzle-orm";
import type { Embedder } from "../../../lib/embeddings/bedrock-embedder";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { EmbeddingProviderError } from "../../../lib/embeddings/embedding-provider-error";
import { buildJobEmbeddingText } from "../../../lib/embeddings/embedding-text";
import {
  sparseVector,
  toVectorLiteral,
  TEST_EMBEDDING_DIMENSIONS,
} from "../db/embedding-vectors";
import { testFactories } from "../db/factories";
import { testDb } from "../db";

export const NOW = new Date("2026-12-22T12:00:00.000Z");
export const EMBEDDED_BEFORE = new Date("2026-01-02T03:04:05.000Z");
export const OTHER_MODEL_ID = "other-embedding-model:1";

export type JobText = {
  title: string;
  locationText: string | null;
  description: string | null;
};

type EmbedHook = (texts: string[]) => Promise<void>;

export function vectorFor(text: string, version = 0): number[] {
  return sparseVector([
    [text.length % TEST_EMBEDDING_DIMENSIONS, 1],
    [TEST_EMBEDDING_DIMENSIONS - 1, version],
  ]);
}

export class FakeEmbedder implements Embedder {
  readonly calls: string[][] = [];
  version = 0;
  beforeAnswering: EmbedHook | null = null;
  failFromCall: number | null = null;

  async embed(texts: string[]): Promise<number[][]> {
    this.calls.push([...texts]);
    if (this.beforeAnswering) await this.beforeAnswering(texts);
    if (this.failFromCall !== null && this.calls.length >= this.failFromCall) {
      throw new EmbeddingProviderError("unavailable");
    }
    return texts.map((text) => vectorFor(text, this.version));
  }
}

export function textOf(job: JobText): string {
  return buildJobEmbeddingText(job);
}

export function validEmbeddingOf(job: { embeddingInputHash?: string }) {
  return {
    embedding: vectorFor(job.embeddingInputHash ?? ""),
    embeddedInputHash: job.embeddingInputHash,
    embeddingModel: EMBEDDING_MODEL_ID,
    embeddedAt: EMBEDDED_BEFORE,
  };
}

export async function insertEmbeddedJobs(
  templateJobId: string,
  count: number,
  embeddedAt: Date,
  idPrefix: string,
): Promise<void> {
  await testDb.execute(sql`
    INSERT INTO jobs (
      board_id, external_source, external_id, title, apply_url,
      first_seen_at, last_seen_at, content_hash, content_changed_at,
      embedding_input_hash, embedding, embedded_input_hash, embedding_model,
      embedded_at
    )
    SELECT
      j.board_id, j.external_source, ${idPrefix} || n, 'Embedded ' || n,
      'https://jobs.ashbyhq.com/bulk/' || ${idPrefix} || n,
      j.first_seen_at, j.last_seen_at, 'bulk-content-hash',
      j.content_changed_at, repeat('b', 64),
      ${toVectorLiteral(sparseVector([[0, 1]]))}::vector, repeat('b', 64),
      ${EMBEDDING_MODEL_ID}, ${embeddedAt.toISOString()}::timestamptz
    FROM jobs j CROSS JOIN generate_series(1, ${count}) AS n
    WHERE j.id = ${templateJobId}
  `);
}

export function jobFactories() {
  return testFactories(testDb);
}
