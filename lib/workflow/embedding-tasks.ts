import { z } from "zod";
import type { Database } from "@/db/types";
import {
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DAILY_JOB_LIMIT,
} from "@/lib/config/parse-config";
import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import {
  embedJobBatch,
  type EmbedJobBatchResult,
} from "@/lib/embeddings/embed-job-batch";
import { listJobsNeedingEmbeddings } from "@/lib/embeddings/list-jobs-needing-embeddings";
import { idSchema } from "./workflow-input";

export type ListEmbeddingBatchesDeps = {
  db: Database;
  now: () => Date;
};

export type EmbedJobsDeps = ListEmbeddingBatchesDeps & {
  embedder: Embedder;
};

const embedJobsInputSchema = z.object({
  jobIds: z.array(idSchema).min(1).max(EMBEDDING_BATCH_SIZE),
});

function chunk(ids: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += size) {
    chunks.push(ids.slice(start, start + size));
  }
  return chunks;
}

export async function listEmbeddingBatches({
  db,
  now,
}: ListEmbeddingBatchesDeps): Promise<{ batches: string[][] }> {
  const jobIds = await listJobsNeedingEmbeddings(
    { db, now: now() },
    EMBEDDING_DAILY_JOB_LIMIT,
  );
  return { batches: chunk(jobIds, EMBEDDING_BATCH_SIZE) };
}

export async function embedJobs(
  { db, embedder, now }: EmbedJobsDeps,
  input: unknown,
): Promise<EmbedJobBatchResult> {
  const { jobIds } = embedJobsInputSchema.parse(input);
  return embedJobBatch({ db, embedder, now: now() }, jobIds);
}
