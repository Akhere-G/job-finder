# 01 — Technical Design Document

**Status:** Canonical · **Scope:** V1–V5 · **Decisions:** [README](README.md), [ADRs](adr/README.md) · **Related:** [Diagrams](02_System_Architecture_Diagrams.md), [Data](04_Database_Schema_and_Data_Model.md), [API](05_API_Specification.md), [Roadmap](06_Implementation_Roadmap.md)

## 1. Purpose and scope by version

BuzzScout helps UK tech job seekers find relevant vacancies from a curated employer catalogue, understand why a role matches, and track their own applications. Candidates always apply on the employer's site. It must become a real product and a portfolio piece showing distributed systems, CI/CD and reliability work.

| Version                               | User value                                                                                                    | Architecture added                                                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **V1** — anonymous discovery          | Guest search → ranked UK shortlist with reasons; saves in the browser                                         | Next.js on Cloud Run, Neon, employer catalogue, three ATS adapters, per-board 24 h cache with on-request refresh of stale boards, rules scorer, IP rate limiting |
| **V2** — accounts and saved searches  | Sign up, Profile, several independent saved searches with result history, saved jobs and application tracking | Better Auth, Profile, SavedSearch, SearchRun and JobMatch tables, matching service run in-process by the web app, Applications                                   |
| **V1.5** — richer criteria            | Employment type, industry, company size, visa sponsorship                                                     | Criteria `schemaVersion` 2, catalogue metadata                                                                                                                   |
| **V3** — daily scouting               | Fresh results every morning; optional email digest per search; semantic matching                              | pgvector embeddings, Step Functions daily workflow, Lambda workers, SQS for on-demand matching and digests, Terraform, CloudWatch                                |
| **V4** — control and maturity         | Digest controls, data export, trust                                                                           | Settings, export, rehearsed runbooks, security, accessibility and cost review                                                                                    |
| **V5** — evidence-driven improvements | Better ranking where measured                                                                                 | LLM rerank trial, CV upload, ANN index, more providers: each only with evidence (Phase 8)                                                                        |

**Out of scope until explicitly approved:** automatic applying, CV writing, scraping arbitrary websites, recruiter features, payments, a universal job index, the company watchlist (D18), web push, per-user send times, and any AI before V3 (D08).

## 2. Design principles

1. **One Next.js application** for UI and HTTP API (D01). Background work from V3 runs in thin Lambda handlers that call the same TypeScript services.
2. **KISS, YAGNI, DRY, SOLID.** Build what the current version needs. Criteria validation, location classification, scoring, status transitions and matching live in one place and are reused.
3. **Pure domain functions** (`lib/domain`), with no Next.js, AWS, database or network imports.
4. **Fetch each board once, share the catalogue** (ADR-001). Provider requests scale with boards, never with users or searches.
5. **At-least-once delivery, exactly-once business effects.** Unique constraints, conditional updates and idempotency keys (D57).
6. **Graceful degradation.** Missing job data lowers rank but never excludes. Provider, embedding or email failures produce clearly labelled partial results, never silent loss.
7. **Cost-aware.** Scale to zero, a serverless database, small Step Functions payloads, and the £10–£20 monthly budget (D10).

## 3. Business operations and modules

| Operation                   | V1–V2                                                                      | V3+                                                                                                                    |
| --------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Ingest jobs**             | `lib/jobs/refresh`: a search refreshes stale boards (lease, 12 s deadline) | Same service, one Lambda invocation per board inside the daily workflow                                                |
| **Generate job embeddings** | —                                                                          | `lib/embeddings`: the database selects missing or stale embeddings; one Lambda invocation per batch                    |
| **Execute SavedSearches**   | `lib/matching`: `executeSearchRun` run in the web app (V2)                 | Same function in the matching Lambda, from the workflow Map (scheduled) or the `search-run-requests` queue (on demand) |
| **Deliver notifications**   | —                                                                          | `lib/notifications`: SQS consumer that sends email digests and records deliveries                                      |

| Module                          | Responsibility                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| `app/`                          | Pages and route handlers: validate, call a service, map to HTTP                                   |
| `lib/domain`                    | Criteria schema and canonicalisation, UK location rules, filters, scorer, status transitions      |
| `lib/ats`                       | Greenhouse, Lever, Ashby adapters → `NormalisedJob`                                               |
| `lib/jobs`                      | Board refresh (lease, fetch, upsert, close) and job queries                                       |
| `lib/search`                    | V1 guest search: refresh stale boards, filter, score, shape results                               |
| `lib/matching` (V2)             | SearchRun lifecycle, candidate retrieval, scoring, JobMatch persistence                           |
| `lib/embeddings` (V3)           | Embedding adapter, input hashes, batch selection, conditional writes                              |
| `lib/notifications` (V3)        | Digest selection, Resend sender, delivery records                                                 |
| `workers/` (V3)                 | Thin Lambda handlers: workflow tasks, matching consumer, notification consumer, scheduler starter |
| `infrastructure/terraform` (V3) | AWS resources                                                                                     |

## 4. V1 guest search path

1. A guest submits roles, location and work mode, and optionally years of experience, a salary floor (with period and currency) and skills.
2. The server validates the request and applies the per-IP rate limit (D11).
3. Fresh boards (successful fetch within 24 hours) are used as they are. Stale boards are claimed with a short lease (`fetch_lease_expires_at` plus a fencing token) and fetched in parallel within the 12-second deadline. No database transaction is held open during HTTP.
4. Each fetched board is validated as a **complete** snapshot. Jobs are upserted on (`external_source`, `external_id`), `last_seen_at` is set, and open jobs missing from the snapshot are closed, all in one transaction. A failed, truncated or rate-limited fetch closes nothing and is reported as partial coverage.
5. Open jobs from active boards are filtered (only `non_uk` location and explicit work-mode conflicts exclude) and scored by the rules scorer. The top 10–20 are returned.
6. Each result carries title, employer, location, work mode, salary or "not listed", a plain-language fit summary and reasons, missing information, apply URL, source, first-seen and last-checked times. Scores are not shown (D17).
7. Saved jobs live in the browser under `buzzscout:saved-jobs:v1`. Nothing about the guest is stored on the server.

## 5. V2 accounts, saved searches and in-process matching

- **Onboarding (D31).**
  1. A guest completes four steps; the criteria draft stays in the browser.
  2. After sign-up the user confirms a few career fields (summary, skills, years of experience).
  3. One transaction creates the Profile, the first SavedSearch and a pending SearchRun.
  4. The web app then executes the run in-process and shows its results.
- **Saved searches (D50).** Any number of independent searches. Status is `active`, `paused` or `archived`. Creating a search, changing its criteria (D42) or pressing "Run now" creates a SearchRun and executes it in-process with the V1 deadline. Stale boards are refreshed exactly as in V1.
- **Profile edits** update the Profile and increase `profiles.version` when matching-relevant fields change. In V2 the rules scorer doesn't read the Profile, so no rerun is needed. From V3 a version change queues reruns of the user's active searches.
- **Results (D51).** Each completed run stores its final 10–20 JobMatches. `/searches/[searchId]` shows the latest completed run and the run history.
- **Applications (D16)** are created only by user actions and never reference runs.

## 6. SearchRun execution (V2+, ADR-004)

`executeSearchRun(searchRunId)` performs one complete execution:

1. **Claim.** `UPDATE search_runs SET status = 'running', lease_expires_at = now() + lease WHERE id = $1 AND (status = 'pending' OR (status = 'running' AND lease_expires_at < now())) RETURNING …`. Nothing returned means another worker has it or it is finished, so exit successfully.
2. **Load** the SavedSearch and Profile, and record `criteria_version`, `profile_version` and `scoring_version` on the run (the criteria snapshot was stored when the run was created).
3. **V3+: ensure query embeddings.** Create or refresh the Profile and search embeddings if missing or stale (ADR-003). Continue without them on failure.
4. **Retrieve candidates** in PostgreSQL (§8). In V2: all open jobs passing the hard filters.
5. **Score and select** the top 20 (configurable 10–20). Ties are broken by final score, then freshness, then job ID.
6. **Complete** in one short transaction:
   - Lock the SavedSearch row (`FOR UPDATE`).
   - If the search is no longer `active`, or its `criteria_version` or the Profile's `version` differs from the run's, mark the run `superseded` and store no matches.
   - Otherwise insert the JobMatches, set counts and coverage, mark the run `complete`, and move `latest_search_run_id` to this run if its `requested_at` is newer than the current latest run's.
7. **Return** `{ searchRunId, status, notificationEligible }`. A run is eligible only if it was scheduled, completed and became the latest run.

Idempotency keys: `scheduled:{savedSearchId}:{londonDate}` for scheduled runs and `on-demand:{savedSearchId}:{Idempotency-Key header}` for user requests (UNIQUE). A replay with the same key returns the existing run. Failures set `status = failed` with a sanitised error code. History is never rewritten.

## 7. V3 daily workflow (ADR-002)

EventBridge Scheduler fires at **05:00 Europe/London**. A thin starter derives the London date from the scheduled timestamp and starts the Standard workflow named `daily-YYYY-MM-DD`, so a repeated delivery maps to the same execution. The run date is the correlation ID in every log line.

| Stage                   | Work                                                                                                                                                                                                         | Starting policy (tune in staging)                                                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A — Ingest boards       | List active board IDs; one inline Map branch per provider; one board per Lambda invocation using §4 steps 3–4                                                                                                | Max 4 concurrent per provider, 10 s per request, 2 retries with backoff and jitter, 60-minute stage budget. A failed board keeps its last good jobs. If ≥ 50% of boards, or every board of one provider, fail: flag a major outage, alarm, and continue      |
| A2 — Embed jobs         | Select open jobs whose embedding is missing or stale (model or `embedding_input_hash` changed); inline Map over batches of 50 IDs                                                                            | Concurrency 2, 2 retries, 45-minute stage budget (raised from 30 for the 150-board catalogue, T22.12), daily maximum. Failed batches stay eligible next day. If the provider is down, continue with deterministic scoring for jobs without a valid embedding |
| B — Match SavedSearches | List active SavedSearch IDs; inline Map, one complete SavedSearch per item (§6)                                                                                                                              | Max concurrency 10 (within database connection budget). One failed search doesn't stop others. A database-wide failure fails the execution and alarms                                                                                                        |
| C — Publish digests     | In each Map iteration, an eligible run sends `{ searchRunId }` to the `notifications` queue. After B, `ReconcileNotifications` re-publishes any eligible scheduled run of the day without a notification row | Publish failures are caught separately from search failures and alarmed                                                                                                                                                                                      |

**Limits:** 256 KB state payload, 25,000 history events per execution and 40 concurrent inline Map iterations. With about 6 events per Map item, one execution fits about 300 boards, 40 embedding batches and about 3,000 saved searches. An alarm fires at 70% of the history budget. Past that point matching moves to child executions or Distributed Map (Phase 8). The overall execution timeout is 4 hours; the target is completion within 2 hours.

**Digest freshness:** results from boards not refreshed successfully for more than 48 hours are left out of digests (they still appear in the UI with their freshness label).

## 8. Ranking (ADR-009)

1. **Hard filters in SQL** before any limit: job open; location not `non_uk`; no explicit work-mode conflict; from V1.5, confirmed conflicts with fields the user marked as must-have. Unknown values never exclude; they lower the score and appear in "Missing information".
2. **Candidates:**
   - V1–V2: every job that passes the filters, scored in process.
   - V3+: a union, deduplicated by job, of up to 80 jobs by exact pgvector cosine similarity to the search target embedding, and up to 20 open jobs without a valid embedding whose title matches a target role (all limits configurable).
3. **Score:**
   - **Rules (all versions):** role/title match, location, work mode, years of experience vs title seniority, salary when comparable (D29), skills; from V1.5 also employment type, industry, company size and sponsorship; vacancy freshness.
   - **V3+:** adds Profile similarity and search-target similarity with configured weights. When a semantic component is missing, weights are renormalised over the available components.
   - Every run records `scoring_method` (`rules` or `hybrid`) and `scoring_version`.
4. **Select and explain.** Keep the top 10–20, with plain-language reasons, missing information and a `score_breakdown`. No percentages (D17).
5. **Evaluate.** Compare rules against hybrid on a labelled UK set (precision@10, nDCG@10, recall, missing-data cohorts, latency, cost) before the V3 beta. LLM reranking is considered only in V5 and only if this evaluation shows a gap it can close.

## 9. Email digests (V3, ADR-010)

1. The notification worker receives `{ searchRunId }` and loads the run and its matches.
2. It checks the search is still active with alerts on, the run is still the latest, the user has digests on and a verified email, and the London date hasn't passed.
3. **New jobs** = this run's matches that are open, not dismissed or applied to by the user, and not in any earlier notification for this search (`notification_jobs`). If none remain, nothing is sent.
4. One transaction inserts the `notifications` row (UNIQUE `saved_search_id`, `digest_date`), its `notification_jobs` and a `notification_deliveries` row (`pending`).
5. It sends through Resend with an idempotency key derived from the delivery ID, then marks the delivery `sent` or `failed`.
   - A redelivered message finds the existing notification and retries only an unsent delivery with the same key.
   - Ineligible deliveries become `suppressed`.
6. SQS allows 5 receives, then the DLQ, which raises an alarm.

On-demand runs never send email. Every digest also appears at `/notifications`.

## 10. Failure, recovery and consistency

| Failure                                                    | Behaviour                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ATS 429, timeout or 5xx                                    | Back off with jitter, honour `Retry-After`, at most 2 retries; keep previous jobs; report partial coverage                                             |
| Truncated or malformed feed                                | Treated as failed; nothing is closed                                                                                                                   |
| Search deadline reached (V1–V2)                            | Return results from boards that are ready; mark partial coverage                                                                                       |
| Duplicate scheduler delivery (V3)                          | Same execution name → no second execution                                                                                                              |
| Duplicate or out-of-order SQS message (V3)                 | Run claim and completion checks (§6), unique keys, notification uniqueness                                                                             |
| Search edited, paused or archived while a run is in flight | Run becomes `superseded`: no results, no digest                                                                                                        |
| Embedding failure (V3)                                     | Jobs stay eligible for the next batch; ranking falls back to rules for them                                                                            |
| Board fails repeatedly                                     | `consecutive_failures` increases; disabled after 5 with an alarm ([catalogue](12_Employer_Catalogue.md))                                               |
| Digest publish fails after a run completed (V3)            | `ReconcileNotifications` re-publishes from the database; results are never lost                                                                        |
| Email provider failure (V3)                                | SQS retries, then DLQ and alarm; replay uses the same idempotency key                                                                                  |
| SQS send fails after the API created a run (V3)            | API returns `202` with `dispatchStatus: "pending"`; the client can retry with the same key; the next workflow run fails pending runs older than 1 hour |
| Too many database connections                              | Pooled connection string; Map and SQS maximum concurrency and reserved Lambda concurrency within the connection budget                                 |
| Job removed from source                                    | Job kept with `closed_at`; hidden from new results; Applications show "Role closed"                                                                    |
| Database unavailable                                       | `503`; queued work retries                                                                                                                             |

## 11. Non-functional targets (to confirm in each beta)

- V1 search p95 < 1.5 s when all boards are fresh; ≤ 12 s with stale boards, then partial results.
- V2 on-demand run p95 < 3 s.
- V3:
  - 99% of daily workflows complete by 07:00 London.
  - No duplicate JobMatches or digests under retry tests.
  - A rehearsed DLQ replay.
- Monthly spend within £10–£20.

## 12. Trade-offs recorded

- **Next.js only vs a separate API:** Next.js only; avoids duplicated contracts and deployments.
- **On-request refresh (V1–V2) vs daily workflow (V3):** On-request refresh needs no AWS and delivers V1 sooner. The daily workflow gives predictable freshness and removes provider calls from user requests.
- **Step Functions vs SQS chain with a sweeper (ADR-002):** managed sequencing, retries and history in exchange for per-transition cost and AWS lock-in at the orchestration layer.
- **Per-search runs vs shared runs (ADR-008):** each search runs alone; identical criteria rarely occur, and querying the catalogue is cheap.
- **Run-scoped results vs one row per search and job (ADR-006):** history is kept, at the cost of storage bounded by retention.
- **No LLM before evidence (ADR-009):** rules and embeddings are explainable and cheap; an LLM comes only if it measurably helps.
