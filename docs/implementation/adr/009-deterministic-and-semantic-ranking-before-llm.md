# ADR-009 — Deterministic and semantic ranking before LLM reranking

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D53 · **Amends:** D14 · **Supersedes:** D45

## Context

LLM reranking costs money per user and job, adds latency and failure modes, and its value is unproven for BuzzScout. Rules scoring is explainable and free. Embedding similarity is cheap once embeddings exist.

## Decision

- **V1–V2:** deterministic rules scorer only (D14, D17, D29).
- **V3+, hybrid:**
  - Mandatory filters in SQL; unknown values never exclude unless the user marked that field as a must-have and the job confirms a conflict.
  - A bounded union of candidates: up to 80 by exact pgvector similarity to the search target embedding, plus up to 20 jobs without a valid embedding whose title matches a target role (configurable).
  - Scoring combines rules factors with Profile and search-target similarity. Weights are configurable and versioned by `scoring_version`. When a component is missing, weights are renormalised.
  - Ties are broken deterministically. Each match keeps a `score_breakdown` and plain-language reasons (no percentages, D17).
- **Evaluation.** Rules vs hybrid on labelled UK vacancies before the V3 beta.
- **LLM reranking** is deferred to V5 and added only if it measurably improves relevance within latency and cost budgets, inside the same matching function (ADR-004).
- **Vector index.** Exact retrieval until about 100,000 embedded open jobs.

## Alternatives

- **LLM rerank of the top 20 from the start (old V5 plan).** Cost and latency before evidence. Deferred.
- **Rules only, forever.** Misses semantic matches across differently worded titles. Maintain as the fallback.

## Trade-offs

- Hybrid weights need an evaluation set to tune. Until then the rules weights dominate.

## Revisit when

- The evaluation set shows hybrid ranking plateauing below the target precision, or users report poor relevance that an LLM demonstrably fixes in offline tests.

## Evaluation result: daily match (T23.16, 25 Dec 2026)

Offline fixture set (`npm run evaluate:fit`): 30 profiles (six tracks, 1–12 years) × 120 adverts, insights from the rules extractor, similarity from the hashing embedder (a bag-of-words proxy for Titan).

| Profile similarity weight | Seniority leak (top 20) | Leak, adverts stating a level | Above level (top 10) | Pay leak | Precision@10 |
| ------------------------- | ----------------------- | ----------------------------- | -------------------- | -------- | ------------ |
| 0 (rules v3)              | 4.3%                    | 0%                            | 5.3%                 | 0%       | 0.66         |
| 0.05                      | 4.3%                    | 0%                            | 6.0%                 | 0%       | 0.66         |
| 0.10–0.15                 | 4.3%                    | 0%                            | 8.0%                 | 0%       | 0.66         |
| 0.20 (as shipped in #310) | 4.3%                    | 0%                            | 8.0%                 | 0%       | 0.67         |
| 0.30                      | 4.3%                    | 0%                            | 8.0%                 | 0%       | 0.69         |

The whole leak comes from adverts that state no level anywhere (title, text or years). Skills held only through projects lower the score of relevant jobs by 12.8 points on average and precision@10 stays 0.66.

**Decision.** Daily match weights 0.95 rules / 0.05 Profile similarity (`hybrid-v3.1`): the largest weight that keeps above-level roles within one point of rules alone. Re-run with Titan embeddings and real anonymised labels once there are users.
