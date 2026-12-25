import { asc, cosineDistance, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { escapeRegExp } from "@/lib/domain/escape-regexp";
import { titleSearchTerms } from "@/lib/domain/role-families";
import { EMBEDDING_MODEL_ID } from "@/lib/embeddings/embedding-model";
import { hasValidEmbedding } from "@/lib/embeddings/valid-embedding";
import type { SearchCriteria } from "@/lib/search/criteria";
import { normaliseText } from "@/lib/domain/normalise-text";
import {
  hardJobFilter,
  JOB_RESULT_SHAPE,
  type SearchDatabase,
} from "@/lib/search/search-jobs";

export type HybridQuery = {
  searchEmbedding: number[];
  profileEmbedding: number[] | null;
  limits: { vector: number; title: number };
};

type CandidateJob = Awaited<ReturnType<typeof findTitleMatches>>[number];

export type HybridCandidate = {
  job: CandidateJob;
  searchSimilarity: number | null;
  profileSimilarity: number | null;
};

const WHITESPACE = /\s+/g;
const PHRASE_START = "(?<![[:alnum:]+#])";
const PHRASE_END = "(?![[:alnum:]+#])";

function similarityTo(
  jobEmbedding: AnyPgColumn,
  embedding: number[],
): SQL<number> {
  return sql<number>`1 - (${cosineDistance(jobEmbedding, embedding)})`;
}

function titleMatchesAnyTerm(
  title: AnyPgColumn,
  terms: readonly string[],
): SQL | undefined {
  const matches = terms.map((term) => {
    const phrase = escapeRegExp(normaliseText(term)).replace(
      WHITESPACE,
      "\\s+",
    );
    return sql`${title} ~* ${`${PHRASE_START}${phrase}${PHRASE_END}`}`;
  });
  return or(...matches);
}

async function findNearestJobs(
  db: SearchDatabase,
  criteria: SearchCriteria,
  { searchEmbedding, profileEmbedding, limits }: HybridQuery,
) {
  return db.query.jobs.findMany({
    ...JOB_RESULT_SHAPE,
    where: {
      AND: [
        hardJobFilter(criteria),
        { RAW: (table) => hasValidEmbedding(table, EMBEDDING_MODEL_ID) },
      ],
    },
    extras: {
      searchSimilarity: (table) =>
        similarityTo(table.embedding, searchEmbedding),
      profileSimilarity: (table) =>
        profileEmbedding
          ? similarityTo(table.embedding, profileEmbedding)
          : sql<number | null>`NULL::float8`,
    },
    orderBy: (table) => [
      cosineDistance(table.embedding, searchEmbedding),
      asc(table.id),
    ],
    limit: limits.vector,
  });
}

async function findTitleMatches(
  db: SearchDatabase,
  criteria: SearchCriteria,
  limit: number,
) {
  const titles = criteria.roles.map((role) => role.title);
  return db.query.jobs.findMany({
    ...JOB_RESULT_SHAPE,
    where: {
      AND: [
        hardJobFilter(criteria),
        {
          RAW: (table, { sql: raw }) =>
            raw`NOT ${hasValidEmbedding(table, EMBEDDING_MODEL_ID)} AND ${titleMatchesAnyTerm(table.title, titleSearchTerms(titles))}`,
        },
      ],
    },
    orderBy: { firstSeenAt: "desc", id: "asc" },
    limit,
  });
}

export async function findHybridCandidates(
  db: SearchDatabase,
  criteria: SearchCriteria,
  query: HybridQuery,
): Promise<HybridCandidate[]> {
  const nearest = await findNearestJobs(db, criteria, query);
  const titleMatches = await findTitleMatches(db, criteria, query.limits.title);

  const candidates: HybridCandidate[] = [];
  for (const { searchSimilarity, profileSimilarity, ...job } of nearest) {
    candidates.push({ job, searchSimilarity, profileSimilarity });
  }
  for (const job of titleMatches) {
    candidates.push({ job, searchSimilarity: null, profileSimilarity: null });
  }
  return candidates;
}
