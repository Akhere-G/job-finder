import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { profiles, savedSearches, users, type relations } from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import { toSearchCriteria } from "@/lib/domain/to-search-criteria";
import type { Embedder } from "./bedrock-embedder";
import { EMBEDDING_MODEL_ID } from "./embedding-model";
import { EmbeddingProviderError } from "./embedding-provider-error";
import {
  buildProfileEmbeddingText,
  buildSearchEmbeddingText,
  hashEmbeddingText,
} from "./embedding-text";

type Database = NodePgDatabase<typeof relations>;

export type EnsureQueryEmbeddingsDeps = {
  db: Database;
  embedder: Embedder;
  now: Date;
};

type EmbeddedRun = Pick<
  SearchRun,
  "savedSearchId" | "criteriaVersion" | "criteriaSnapshot"
>;

type StoredEmbedding = {
  embeddingInputHash: string | null;
  embeddedInputHash: string | null;
  embeddingModel: string | null;
  embeddedAt: Date | null;
};

type EmbeddingTarget = {
  text: string;
  hash: string;
  stored: StoredEmbedding;
  markPending(): Promise<void>;
  store(vector: number[]): Promise<void>;
};

type Account = { name: string; email: string };

const EMAIL_SEPARATOR = "@";
const WHITESPACE = /\s+/;

function isEmbeddedFor(target: EmbeddingTarget): boolean {
  const { stored, hash } = target;
  return (
    stored.embeddedAt !== null &&
    stored.embeddingInputHash === hash &&
    stored.embeddedInputHash === hash &&
    stored.embeddingModel === EMBEDDING_MODEL_ID
  );
}

function knownNamesOf({ name, email }: Account): string[] {
  const fullName = name.trim();
  const nameParts =
    fullName === "" ? [] : [fullName, ...fullName.split(WHITESPACE)];
  const localPart = email.split(EMAIL_SEPARATOR)[0];
  return [...nameParts, email, localPart];
}

function embeddingWrite(
  hash: string,
  vector: number[],
  now: Date,
): StoredEmbedding & { embedding: number[] } {
  return {
    embedding: vector,
    embeddingInputHash: hash,
    embeddedInputHash: hash,
    embeddingModel: EMBEDDING_MODEL_ID,
    embeddedAt: now,
  };
}

async function readSearchOwner(db: Database, savedSearchId: string) {
  const [owner] = await db
    .select({
      userId: savedSearches.userId,
      criteriaVersion: savedSearches.criteriaVersion,
      embeddingInputHash: savedSearches.embeddingInputHash,
      embeddedInputHash: savedSearches.embeddedInputHash,
      embeddingModel: savedSearches.embeddingModel,
      embeddedAt: savedSearches.embeddedAt,
      name: users.name,
      email: users.email,
    })
    .from(savedSearches)
    .innerJoin(users, eq(users.id, savedSearches.userId))
    .where(eq(savedSearches.id, savedSearchId));
  return owner;
}

async function readProfile(db: Database, userId: string) {
  const [profile] = await db
    .select({
      version: profiles.version,
      summary: profiles.summary,
      skills: profiles.skills,
      yearsExperience: profiles.yearsExperience,
      embeddingInputHash: profiles.embeddingInputHash,
      embeddedInputHash: profiles.embeddedInputHash,
      embeddingModel: profiles.embeddingModel,
      embeddedAt: profiles.embeddedAt,
    })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return profile;
}

async function profileTarget(
  { db, now }: EnsureQueryEmbeddingsDeps,
  userId: string,
  knownNames: string[],
): Promise<EmbeddingTarget | undefined> {
  const profile = await readProfile(db, userId);
  if (!profile) return;
  const text = buildProfileEmbeddingText(profile, { knownNames });
  const hash = hashEmbeddingText(text);
  const isSameProfileVersion = and(
    eq(profiles.userId, userId),
    eq(profiles.version, profile.version),
  );
  return {
    text,
    hash,
    stored: profile,
    async markPending() {
      await db
        .update(profiles)
        .set({ embeddingInputHash: hash })
        .where(isSameProfileVersion);
    },
    async store(vector) {
      await db
        .update(profiles)
        .set(embeddingWrite(hash, vector, now))
        .where(
          and(isSameProfileVersion, eq(profiles.embeddingInputHash, hash)),
        );
    },
  };
}

function searchTarget(
  { db, now }: EnsureQueryEmbeddingsDeps,
  run: EmbeddedRun,
  stored: StoredEmbedding,
  knownNames: string[],
): EmbeddingTarget {
  const criteria = toSearchCriteria(run.criteriaSnapshot);
  const text = buildSearchEmbeddingText(
    {
      roles: criteria.roles,
      skills: criteria.skills ?? [],
      yearsExperience: criteria.yearsExperience ?? null,
    },
    { knownNames },
  );
  const hash = hashEmbeddingText(text);
  const isSameCriteriaVersion = and(
    eq(savedSearches.id, run.savedSearchId),
    eq(savedSearches.criteriaVersion, run.criteriaVersion),
  );
  return {
    text,
    hash,
    stored,
    async markPending() {
      await db
        .update(savedSearches)
        .set({ embeddingInputHash: hash })
        .where(isSameCriteriaVersion);
    },
    async store(vector) {
      await db
        .update(savedSearches)
        .set(embeddingWrite(hash, vector, now))
        .where(
          and(
            isSameCriteriaVersion,
            eq(savedSearches.embeddingInputHash, hash),
          ),
        );
    },
  };
}

async function requestVectors(
  embedder: Embedder,
  targets: EmbeddingTarget[],
): Promise<number[][]> {
  const vectors = await embedder.embed(targets.map((target) => target.text));
  if (vectors.length !== targets.length) {
    throw new EmbeddingProviderError("invalid_response");
  }
  return vectors;
}

export async function ensureQueryEmbeddings(
  deps: EnsureQueryEmbeddingsDeps,
  run: EmbeddedRun,
): Promise<void> {
  const owner = await readSearchOwner(deps.db, run.savedSearchId);
  if (!owner) return;
  const knownNames = knownNamesOf(owner);

  const candidates: (EmbeddingTarget | undefined)[] = [
    await profileTarget(deps, owner.userId, knownNames),
    owner.criteriaVersion === run.criteriaVersion
      ? searchTarget(deps, run, owner, knownNames)
      : undefined,
  ];
  const stale: EmbeddingTarget[] = [];
  for (const target of candidates) {
    if (target && !isEmbeddedFor(target)) stale.push(target);
  }
  for (const target of stale) {
    await target.markPending();
  }

  const pending = stale.filter((target) => target.text !== "");
  if (pending.length === 0) return;

  const vectors = await requestVectors(deps.embedder, pending);
  for (const [index, target] of pending.entries()) {
    await target.store(vectors[index]);
  }
}
