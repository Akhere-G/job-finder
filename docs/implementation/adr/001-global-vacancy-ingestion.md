# ADR-001 — Global vacancy ingestion instead of external searches per user

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D15 (reaffirmed), D46

## Context

Greenhouse, Lever and Ashby expose one public feed per employer board. None of them offers a search API across employers. Fetching boards for each user or each SavedSearch would multiply provider requests by the number of searches, break the providers' fair-use expectations and add latency.

## Decision

- BuzzScout fetches each catalogue board (`employer_boards`) **at most once per day**, whoever asks, and stores every vacancy in one shared PostgreSQL catalogue (`jobs`).
- **V1–V2:** a request refreshes only stale boards (24-hour cache, lease with fencing token, 12 s deadline; D15). There is no scheduler yet, and this per-board refresh is not a full ingestion cycle.
- **V3+:** the daily Step Functions workflow (ADR-002) takes at most one successful snapshot per board and London date, so a 23- or 25-hour clock-change day still runs once. User requests and on-demand matching only read the catalogue.
- Each of Greenhouse, Lever and Ashby has an adapter behind a shared complete-board interface. Freshness (`last_seen_at`) is updated separately from content changes (`content_hash`). Absent vacancies are closed only after a successful, complete retrieval.
- Employer discovery and revalidation are separate operational work ([catalogue spec](../12_Employer_Catalogue.md)).

## Alternatives

- **Fetch per search or per user.** Simple to explain, but provider calls grow with users, and it is slow and impolite to providers. Rejected.
- **Third-party aggregated job APIs.** Wider coverage, but they cost money, add licensing questions and reduce control over freshness and provenance. Deferred.

## Trade-offs

- Coverage is limited to the curated catalogue (`12_Employer_Catalogue.md`). The target is one complete snapshot each London day; failures can leave older catalogue data.
- The catalogue grows over time, so retention rules (D44) are needed.

## Amendment (Dec 2026, D60)

Ingestion stores only tech job titles. A stored non-tech job is deleted instead of closed when no application, job match or digest references it; a referenced one is closed and kept. Only a complete snapshot closes or deletes anything.

## Revisit when

- A provider publishes a cross-employer search API with acceptable terms.
- The catalogue exceeds what one daily workflow can refresh within its window. Consider adaptive polling or Distributed Map (Phase 8).
