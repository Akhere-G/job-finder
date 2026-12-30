# ADR-008 — Defer shared SearchDefinitions and cross-user search deduplication

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D56 · **Replaces:** the earlier V3 plan of shared `search_runs` per criteria hash with `user_searches` and `job_searches`

## Context

The earlier design grouped saved searches by criteria hash so that identical criteria shared one run. In practice, criteria include skills, salary and experience, so hashes rarely match between users. The work being shared (querying a PostgreSQL catalogue of a few thousand jobs and scoring them) is cheap. External requests are already deduplicated per board (ADR-001).

## Decision

- Each SavedSearch executes on its own (ADR-004). There is no SearchDefinition entity, no overlapping-search candidate groups and no SearchRunJob table.
- External ingestion stays deduplicated at the board level.
- `criteria_hash` is kept only to detect criteria changes (D42).

## Alternatives

- **Exact-hash shared runs.** Little sharing, three extra tables and harder reasoning. Rejected for now.
- **Broader candidate groups.** Optimises the cheapest step. Rejected for now.

## Trade-offs

- Identical searches by different users are computed twice. Measure the database and worker costs in beta.

## Revisit when

- Measured matching cost per day (database time, Lambda duration, AI tokens) becomes material, **and** a sample shows a meaningful share of active searches would actually share work.
