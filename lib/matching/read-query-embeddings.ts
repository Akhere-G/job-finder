import { and, eq } from "drizzle-orm";
import { profiles, savedSearches } from "@/db/schema";
import type { Database } from "@/db/types";
import { EMBEDDING_MODEL_ID } from "@/lib/embeddings/embedding-model";
import { hasValidEmbedding } from "@/lib/embeddings/valid-embedding";

export type QueryEmbeddings = {
  searchEmbedding: number[];
  profileEmbedding: number[] | null;
};

async function readProfileEmbedding(
  db: Database,
  userId: string,
): Promise<number[] | null> {
  const [profile] = await db
    .select({ embedding: profiles.embedding })
    .from(profiles)
    .where(
      and(
        eq(profiles.userId, userId),
        hasValidEmbedding(profiles, EMBEDDING_MODEL_ID),
      ),
    );
  return profile?.embedding ?? null;
}

export async function readQueryEmbeddings(
  db: Database,
  savedSearchId: string,
): Promise<QueryEmbeddings | undefined> {
  const [search] = await db
    .select({
      userId: savedSearches.userId,
      embedding: savedSearches.embedding,
    })
    .from(savedSearches)
    .where(
      and(
        eq(savedSearches.id, savedSearchId),
        hasValidEmbedding(savedSearches, EMBEDDING_MODEL_ID),
      ),
    );
  if (!search?.embedding) return;
  return {
    searchEmbedding: search.embedding,
    profileEmbedding: await readProfileEmbedding(db, search.userId),
  };
}
