import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Embedder } from "../../../lib/embeddings/bedrock-embedder";
import {
  EMBEDDING_PRICE_PER_1K_TOKENS_USD,
  evaluateRanking,
} from "../../../lib/evaluation/evaluate-ranking";
import { createHashingEmbedder } from "../../../lib/evaluation/hashing-embedder";
import { emptyTables, endConnection, testDb } from "../db";
import { sparseVector } from "../db/embedding-vectors";
import {
  labelledSearches,
  seedEmbeddedEvaluationJobs,
} from "./ranking-fixtures";

const CLOCK_TICK_MS = 10;
const CHARACTERS_PER_TOKEN = 4;
const TOKENS_PER_PRICE_UNIT = 1000;
const COST_PRECISION = 12;
const SEARCH_AXIS_NO_JOB_USES = 1023;
const SIMILARITY_ONLY_WEIGHTS = {
  rules: 0,
  searchSimilarity: 1,
  profileSimilarity: 0,
};

function createCountingClock(): () => number {
  let elapsed = 0;
  return () => {
    elapsed += CLOCK_TICK_MS;
    return elapsed;
  };
}

function recordTexts(inner: Embedder) {
  const texts: string[] = [];
  const embedder: Embedder = {
    async embed(batch) {
      texts.push(...batch);
      return inner.embed(batch);
    },
  };
  return { texts, embedder };
}

const constantVectorEmbedder: Embedder = {
  async embed(texts) {
    return texts.map(() => sparseVector([[SEARCH_AXIS_NO_JOB_USES, 1]]));
  },
};

function evaluateWith(
  embedder: Embedder,
  weights?: typeof SIMILARITY_ONLY_WEIGHTS,
) {
  return evaluateRanking({
    db: testDb,
    embedder,
    searches: labelledSearches,
    now: createCountingClock(),
    weights,
  });
}

const METRIC_TOLERANCE = 1e-9;

describe("evaluateRanking", () => {
  beforeAll(async () => {
    await emptyTables();
    await seedEmbeddedEvaluationJobs(createHashingEmbedder());
  });
  afterAll(endConnection);

  it("reports bounded quality metrics and clock-based latency for both methods without any network call", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const report = await evaluateWith(createHashingEmbedder());

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    expect(report.searches.map((row) => row.id)).toEqual(
      labelledSearches.map((search) => search.id),
    );
    for (const method of [report.rules, report.hybrid]) {
      for (const quality of [
        method.precisionAt10,
        method.ndcgAt10,
        method.recallAt20,
      ]) {
        expect(Number.isFinite(quality)).toBe(true);
        expect(quality).toBeGreaterThan(0);
        expect(quality).toBeLessThanOrEqual(1);
      }
      expect(method.latencyMsP50).toBeGreaterThan(0);
      expect(method.latencyMsP50 % CLOCK_TICK_MS).toBe(0);
      expect(method.latencyMsP95).toBeGreaterThanOrEqual(method.latencyMsP50);
    }
  });

  it("passes when hybrid ranking is at least as good as rules on the labelled set", async () => {
    const report = await evaluateWith(createHashingEmbedder());

    expect(report.hybrid.ndcgAt10).toBeGreaterThanOrEqual(
      report.rules.ndcgAt10 - METRIC_TOLERANCE,
    );
    expect(report.hybrid.precisionAt10).toBeGreaterThanOrEqual(
      report.rules.precisionAt10 - METRIC_TOLERANCE,
    );
    expect(report.passes).toBe(true);
  });

  it("gives an identical report on a second run", async () => {
    const first = await evaluateWith(createHashingEmbedder());
    const second = await evaluateWith(createHashingEmbedder());

    expect(second).toEqual(first);
  });

  it("estimates the embedding cost from the search texts it embedded", async () => {
    const { texts, embedder } = recordTexts(createHashingEmbedder());

    const report = await evaluateWith(embedder);

    const characters = texts.reduce((sum, text) => sum + text.length, 0);
    const expectedTokens = Math.ceil(characters / CHARACTERS_PER_TOKEN);
    expect(texts).toHaveLength(labelledSearches.length);
    expect(report.cost.queryEmbeddingTokensEstimate).toBe(expectedTokens);
    expect(report.cost).not.toHaveProperty("embeddedTokensEstimate");
    expect(EMBEDDING_PRICE_PER_1K_TOKENS_USD).toBe(0.00002);
    expect(report.cost.estimatedCostUsd).toBeCloseTo(
      (expectedTokens / TOKENS_PER_PRICE_UNIT) *
        EMBEDDING_PRICE_PER_1K_TOKENS_USD,
      COST_PRECISION,
    );
  });

  it("fails when hybrid ranking by an unrelated similarity is worse than rules", async () => {
    const report = await evaluateWith(
      constantVectorEmbedder,
      SIMILARITY_ONLY_WEIGHTS,
    );

    expect(report.hybrid.ndcgAt10).toBeLessThan(report.rules.ndcgAt10);
    expect(report.hybrid.precisionAt10).toBeLessThan(
      report.rules.precisionAt10,
    );
    expect(report.passes).toBe(false);
  });
});
