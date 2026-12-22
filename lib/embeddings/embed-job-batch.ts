import { and, eq, inArray, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { employerBoards, jobs, type relations } from "@/db/schema";
import type { Embedder } from "./bedrock-embedder";
import { EMBEDDING_MODEL_ID } from "./embedding-model";
import { EmbeddingProviderError } from "./embedding-provider-error";
import { buildJobEmbeddingText } from "./embedding-text";

type Database = NodePgDatabase<typeof relations>;

export type EmbedJobBatchDeps = {
  db: Database;
  embedder: Embedder;
  now: Date;
};

export type EmbedJobBatchResult = { embedded: number; skipped: number };

function logEvent(event: string, details: Record<string, string | number>) {
  console.error(JSON.stringify({ event, ...details }));
}

async function readOpenJobs(db: Database, jobIds: string[]) {
  return db
    .select({
      id: jobs.id,
      embeddingInputHash: jobs.embeddingInputHash,
      title: jobs.title,
      locationText: jobs.locationText,
      description: jobs.description,
    })
    .from(jobs)
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .where(
      and(
        inArray(jobs.id, jobIds),
        isNull(jobs.closedAt),
        eq(employerBoards.active, true),
      ),
    );
}

async function requestVectors(
  embedder: Embedder,
  texts: string[],
): Promise<number[][]> {
  try {
    const vectors = await embedder.embed(texts);
    if (vectors.length !== texts.length) {
      throw new EmbeddingProviderError("invalid_response");
    }
    return vectors;
  } catch (error) {
    logEvent("embedding_batch_failed", {
      jobCount: texts.length,
      reason: error instanceof EmbeddingProviderError ? error.code : "unknown",
    });
    throw error;
  }
}

export async function embedJobBatch(
  { db, embedder, now }: EmbedJobBatchDeps,
  jobIds: string[],
): Promise<EmbedJobBatchResult> {
  const openJobs = await readOpenJobs(db, jobIds);
  if (openJobs.length === 0) return { embedded: 0, skipped: jobIds.length };

  const vectors = await requestVectors(
    embedder,
    openJobs.map(buildJobEmbeddingText),
  );

  let embedded = 0;
  for (const [index, job] of openJobs.entries()) {
    const written = await db
      .update(jobs)
      .set({
        embedding: vectors[index],
        embeddedInputHash: job.embeddingInputHash,
        embeddingModel: EMBEDDING_MODEL_ID,
        embeddedAt: now,
      })
      .where(
        and(
          eq(jobs.id, job.id),
          eq(jobs.embeddingInputHash, job.embeddingInputHash),
          isNull(jobs.closedAt),
        ),
      )
      .returning({ id: jobs.id });
    embedded += written.length;
  }

  logEvent("embedding_batch_completed", {
    embedded,
    skipped: jobIds.length - embedded,
  });
  return { embedded, skipped: jobIds.length - embedded };
}
