import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { profiles, type relations } from "@/db/schema";
import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import { EMBEDDING_MODEL_ID } from "@/lib/embeddings/embedding-model";
import { EmbeddingProviderError } from "@/lib/embeddings/embedding-provider-error";
import {
  buildMatchProfileEmbeddingText,
  hashEmbeddingText,
} from "@/lib/embeddings/embedding-text";
import { knownNamesFor } from "@/lib/embeddings/redact-contact-details";
import { hasValidEmbedding } from "@/lib/embeddings/valid-embedding";
import type { MatchProfile } from "./read-match-profile";

type Database = NodePgDatabase<typeof relations>;

export type ProfileEmbeddingDeps = {
  db: Database;
  embedder: Embedder;
  now: Date;
};

const UNKNOWN_EMBEDDING_FAILURE = "unknown";

function sameVersion(profile: MatchProfile) {
  return and(
    eq(profiles.userId, profile.userId),
    eq(profiles.version, profile.version),
  );
}

async function readStoredEmbedding(
  db: Database,
  profile: MatchProfile,
  hash: string,
): Promise<number[] | null> {
  const [stored] = await db
    .select({ embedding: profiles.embedding })
    .from(profiles)
    .where(
      and(
        sameVersion(profile),
        eq(profiles.embeddingInputHash, hash),
        sql`${hasValidEmbedding(profiles, EMBEDDING_MODEL_ID)}`,
      ),
    );
  return stored?.embedding ?? null;
}

async function embedProfile(
  { db, embedder, now }: ProfileEmbeddingDeps,
  profile: MatchProfile,
  text: string,
  hash: string,
): Promise<number[]> {
  await db
    .update(profiles)
    .set({ embeddingInputHash: hash })
    .where(sameVersion(profile));
  const [vector] = await embedder.embed([text]);
  if (!vector) throw new EmbeddingProviderError("invalid_response");
  await db
    .update(profiles)
    .set({
      embedding: vector,
      embeddedInputHash: hash,
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: now,
    })
    .where(and(sameVersion(profile), eq(profiles.embeddingInputHash, hash)));
  return vector;
}

export async function ensureMatchProfileEmbedding(
  deps: ProfileEmbeddingDeps,
  profile: MatchProfile,
): Promise<number[] | null> {
  const text = buildMatchProfileEmbeddingText(
    { ...profile, extraSkills: profile.scoring.extraSkills },
    { knownNames: knownNamesFor(profile.owner) },
  );
  if (text === "") return null;
  const hash = hashEmbeddingText(text);
  try {
    const stored = await readStoredEmbedding(deps.db, profile, hash);
    return stored ?? (await embedProfile(deps, profile, text, hash));
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "embedding_failed",
        userId: profile.userId,
        code:
          error instanceof EmbeddingProviderError
            ? error.code
            : UNKNOWN_EMBEDDING_FAILURE,
      }),
    );
    return null;
  }
}
