# ADR-006 — JobMatches belong to a SearchRun

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D51 · **Supersedes:** D40 (`match_runs` with upserted per-search `job_matches`), D41 (incremental matching)

## Context

Users need to see each search's latest results, compare them with earlier runs, and receive digests of newly recommended jobs. D40 upserted one row per (search, job). That kept only the latest state and blurred what a given run actually recommended.

## Decision

- `job_matches` rows belong to one `search_runs` row: UNIQUE (`search_run_id`, `job_id`), UNIQUE (`search_run_id`, `rank`), with `final_score`, optional `score_breakdown` and explanations.
- **Only the final selected recommendations are stored** (10–20 per run). Unranked candidates are never persisted.
- The same Job can appear in many runs and many SavedSearches.
- A run's matches are inserted in the **same transaction** that marks the run `complete`. A completed run therefore always has its results, and a superseded run has none.
- Digest relevance uses the previous completed scheduled shortlist, accepted digest history within retention, and fresh eligibility checks (ADR-010).
- **Retention:** runs and their matches are kept 90 days, except each SavedSearch's latest completed run, which is kept while the search exists (D44). Everything is deleted with the user.
- Each run reads the whole open catalogue through PostgreSQL filters and candidate limits. D41's incremental "changed since last run" matching is withdrawn: candidate limits keep reads small, and full runs make every run's results complete.

## Alternatives

- **Upsert the latest match per search and job (D40).** Smaller, but it loses run history and makes "what did we recommend on Tuesday" unanswerable. Superseded.
- **Persist every candidate (SearchRunJob).** Storage grows with candidates × runs for no product use. Rejected.

## Trade-offs

- Storage grows with runs × results. Bounded by retention (at 1,000 users with 1.5 searches each, roughly 30,000 rows a day before deletion).

## Revisit when

- Storage or query cost from `job_matches` becomes significant, or users need more than 90 days of history.
