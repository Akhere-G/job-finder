import type { Database } from "@/db/types";
import { HYBRID_WEIGHTS } from "@/lib/config/parse-config";
import type { HybridWeights } from "@/lib/domain/hybrid-score";
import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import { buildSearchEmbeddingText } from "@/lib/embeddings/embedding-text";
import { rankByHybrid, rankByRules } from "@/lib/matching/rank-catalogue";
import type { LabelledSearch } from "./labelled-search-schema";
import {
  ndcgAtK,
  precisionAtK,
  recallAtK,
  type RelevanceLabels,
} from "./ranking-metrics";

export const EMBEDDING_PRICE_PER_1K_TOKENS_USD = 0.00002;

const PRECISION_K = 10;
const NDCG_K = 10;
const RECALL_K = 20;
const CHARACTERS_PER_TOKEN = 4;
const TOKENS_PER_PRICE_UNIT = 1000;
const MEDIAN_PERCENTILE = 0.5;
const SLOW_PERCENTILE = 0.95;
const METRIC_TOLERANCE = 1e-9;
const NO_KNOWN_NAMES: string[] = [];

export type EvaluationDeps = {
  db: Database;
  embedder: Embedder;
  searches: readonly LabelledSearch[];
  now?: () => number;
  weights?: HybridWeights;
};

type JobIdentity = { externalSource: string; externalId: string };

type SearchQuality = {
  precisionAt10: number;
  ndcgAt10: number;
  recallAt20: number;
};

type SearchResult = SearchQuality & { latencyMs: number };

export type MethodReport = SearchQuality & {
  latencyMsP50: number;
  latencyMsP95: number;
};

export type SearchReport = {
  id: string;
  rules: SearchResult;
  hybrid: SearchResult;
};

export type EvaluationReport = {
  searches: SearchReport[];
  rules: MethodReport;
  hybrid: MethodReport;
  cost: { queryEmbeddingTokensEstimate: number; estimatedCostUsd: number };
  passes: boolean;
};

function jobKey(source: string, externalId: string): string {
  return `${source}:${externalId}`;
}

function toRelevanceLabels(search: LabelledSearch): RelevanceLabels {
  const labels = new Map<string, number>();
  for (const label of search.labels) {
    labels.set(jobKey(label.source, label.externalId), label.relevance);
  }
  return labels;
}

function buildSearchText({ criteria }: LabelledSearch): string {
  return buildSearchEmbeddingText(
    {
      roles: criteria.roles,
      skills: criteria.skills ?? [],
      yearsExperience: criteria.yearsExperience ?? null,
    },
    { knownNames: NO_KNOWN_NAMES },
  );
}

async function measure(
  now: () => number,
  rank: () => Promise<{ matches: { job: JobIdentity }[] }>,
): Promise<{ resultIds: string[]; latencyMs: number }> {
  const startedAt = now();
  const { matches } = await rank();
  const latencyMs = now() - startedAt;
  return {
    resultIds: matches.map(({ job }) =>
      jobKey(job.externalSource, job.externalId),
    ),
    latencyMs,
  };
}

function scoreResult(
  resultIds: readonly string[],
  labels: RelevanceLabels,
  latencyMs: number,
): SearchResult {
  return {
    precisionAt10: precisionAtK(resultIds, labels, PRECISION_K),
    ndcgAt10: ndcgAtK(resultIds, labels, NDCG_K),
    recallAt20: recallAtK(resultIds, labels, RECALL_K),
    latencyMs,
  };
}

function isAtLeast(value: number, baseline: number): boolean {
  return value >= baseline - METRIC_TOLERANCE;
}

function mean(values: readonly number[]): number {
  let total = 0;
  for (const value of values) total += value;
  return total / values.length;
}

function percentile(values: readonly number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(fraction * sorted.length) - 1];
}

function summarise(results: readonly SearchResult[]): MethodReport {
  const latencies = results.map((result) => result.latencyMs);
  return {
    precisionAt10: mean(results.map((result) => result.precisionAt10)),
    ndcgAt10: mean(results.map((result) => result.ndcgAt10)),
    recallAt20: mean(results.map((result) => result.recallAt20)),
    latencyMsP50: percentile(latencies, MEDIAN_PERCENTILE),
    latencyMsP95: percentile(latencies, SLOW_PERCENTILE),
  };
}

function estimateCost(texts: readonly string[]) {
  let characters = 0;
  for (const text of texts) characters += text.length;
  const queryEmbeddingTokensEstimate = Math.ceil(
    characters / CHARACTERS_PER_TOKEN,
  );
  return {
    queryEmbeddingTokensEstimate,
    estimatedCostUsd:
      (queryEmbeddingTokensEstimate / TOKENS_PER_PRICE_UNIT) *
      EMBEDDING_PRICE_PER_1K_TOKENS_USD,
  };
}

export async function evaluateRanking({
  db,
  embedder,
  searches,
  now = () => performance.now(),
  weights = HYBRID_WEIGHTS,
}: EvaluationDeps): Promise<EvaluationReport> {
  const texts = searches.map(buildSearchText);
  const searchEmbeddings = await embedder.embed(texts);

  const reports: SearchReport[] = [];
  for (const [index, search] of searches.entries()) {
    const labels = toRelevanceLabels(search);
    const rules = await measure(now, () => rankByRules(db, search.criteria));
    const hybrid = await measure(now, () =>
      rankByHybrid(
        db,
        search.criteria,
        { searchEmbedding: searchEmbeddings[index], profileEmbedding: null },
        weights,
      ),
    );
    reports.push({
      id: search.id,
      rules: scoreResult(rules.resultIds, labels, rules.latencyMs),
      hybrid: scoreResult(hybrid.resultIds, labels, hybrid.latencyMs),
    });
  }

  const rules = summarise(reports.map((report) => report.rules));
  const hybrid = summarise(reports.map((report) => report.hybrid));
  return {
    searches: reports,
    rules,
    hybrid,
    cost: estimateCost(texts),
    passes:
      isAtLeast(hybrid.ndcgAt10, rules.ndcgAt10) &&
      isAtLeast(hybrid.precisionAt10, rules.precisionAt10),
  };
}
