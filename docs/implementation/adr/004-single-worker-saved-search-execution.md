# ADR-004 — One worker executes one complete SavedSearch

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D49

## Context

Matching one SavedSearch means: load the search and profile, retrieve candidates, filter, score, select the top results and persist them. Splitting that into retrieval, ranking and finalisation workers connected by queues would add messages, partial states and fan-in before beta performance measurements justify a split.

## Decision

- Scheduled and on-demand invocations share the same portable matching service and Lambda. A scheduled request creates or resumes a run per search and London date. On-demand consumes an accepted SearchRun ID from SQS. A durable pending row supports repair after publication failure.
- The service captures Profile, search criteria and lifecycle versions, claims work, ensures a valid career vector when possible, retrieves and filters catalogue candidates, scores them and commits the top 10–20. Return the run ID and notification eligibility.
- The run is claimed with a conditional `UPDATE` and a lease. Completion rechecks the search status and versions under a row lock (otherwise `superseded`). The latest pointer moves only to a run with a newer `requested_at` (D57). See `01` §6.
- The function runs in-process in the web app in V2, and in the matching Lambda from V3.

## Alternatives

- **Separate retrieval, ranking and finalisation workers.** More moving parts, more failure modes, no measured need. Deferred.
- **Score all searches in one invocation.** One failure or timeout affects everyone, and it is harder to retry. Rejected.

## Trade-offs

- A slow search occupies a worker for its whole duration. Bounded by the candidate limit and a 60-second Lambda timeout.
- LLM reranking, if adopted, must fit inside the same invocation's time budget, or justify a separate step at that point.

## Revisit when

- p95 execution time exceeds 10 seconds, or LLM reranking needs its own concurrency or rate limiting.
