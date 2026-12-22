import { EMBEDDING_BATCH_SIZE } from "@/lib/config/parse-config";
import { embedJobBatch, type EmbedJobBatchDeps } from "./embed-job-batch";
import { EmbeddingProviderError } from "./embedding-provider-error";
import { listJobsNeedingEmbeddings } from "./list-jobs-needing-embeddings";

export type EmbedPendingJobsResult = {
  embedded: number;
  skipped: number;
  failed: boolean;
};

export async function embedPendingJobs(
  deps: EmbedJobBatchDeps,
  { limit }: { limit: number },
): Promise<EmbedPendingJobsResult> {
  const jobIds = await listJobsNeedingEmbeddings(deps, limit);
  const result: EmbedPendingJobsResult = {
    embedded: 0,
    skipped: 0,
    failed: false,
  };

  for (let start = 0; start < jobIds.length; start += EMBEDDING_BATCH_SIZE) {
    try {
      const batch = await embedJobBatch(
        deps,
        jobIds.slice(start, start + EMBEDDING_BATCH_SIZE),
      );
      result.embedded += batch.embedded;
      result.skipped += batch.skipped;
    } catch (error) {
      if (!(error instanceof EmbeddingProviderError)) throw error;
      return { ...result, failed: true };
    }
  }
  return result;
}
