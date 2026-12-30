# BuzzScout — Search architecture and distributed processing review

**Status:** Historical. This intermediate review informed D40–D45 and was superseded by the approved V1 pipeline. Its recommendations below are preserved for context. See the [active decision register](../implementation/README.md) and [ADRs](../implementation/adr/README.md).
**Date:** 1 December 2026 · **Reviewed against:** decision register D01–D39 (`docs/implementation/README.md`), specs 01, 04, 05, 06, V1 and V2 sprint plans, repository at `bf16293`.

---

## Summary

Most of the proposal's goals are already in the roadmap. Board ingestion is shared and runs per board (D15, D21). Job embeddings are keyed by content hash (04 §8). Fan-out is idempotent and uses unique keys (01 §2.6). Notifications are deduplicated per saved search per day (D07).

The genuinely new parts are SearchDefinition, broad candidate groups, SearchRunJob, IngestionRun, Step Functions and versioning SavedSearch rows. **They mostly optimise the cheap part of the system.** Rules scoring a few thousand jobs costs milliseconds. Removing duplicate search criteria saves almost nothing. The real costs are:

1. **Reading the job catalogue from Neon** for every match (database egress and compute), and
2. **LLM tokens** in V5.

Both are solved by **incremental matching** (score only jobs that are new or changed since a search was last matched) and **score caching** (key LLM results by profile version, criteria version and job content hash). Removing duplicate searches does not solve them.

**Recommendation:**

- **V1:** no changes. Build it as planned.
- **Before the V2 schema tickets (T10.1):** decide whether to split _JobMatch_ (system recommendation) from _Application_ (user intent). The `application_status` enum in V2 depends on it. I recommend the split.
- **V3:** simplify the plan. Replace the shared `search_runs` + `user_searches` + `job_searches` with one `match_runs` table (one per saved search per day) and one `job_matches` table. Drop "two users with the same criteria share one run" as a goal. Keep EventBridge, SQS, DLQs, the sweeper and the idempotency tests. The distributed-systems learning stays intact.
- **V5:** add per-search target embeddings and a cached, capped LLM rerank of _new_ candidates only. Add retention rules for descriptions and embeddings of closed jobs.
- **Reject or defer:** separate SearchDefinition table, overlapping-search groups, IngestionRun barrier, Step Functions, transactional outbox, row-versioned SavedSearches, cross-source job merging, ANN index before ~100k embedded jobs.

---

## A. Current architecture assessment

### What exists in the repository today

Only V1 foundations exist: the create-next-app starter, Vitest and Playwright set up (issue #1, closed), a Dockerfile and `docker-compose.yml` (this branch). There is no schema, adapter, search, profile, saved-search, matching, embedding or notification code. **Everything else below is planned, not built.**

Side issues spotted in `docker-compose.yml` (not part of this review's scope):

- It pins `postgres:19-alpine`, but D02 says Postgres 17.
- `-postgres_data:/var/lib/postgresql` is missing a space after the dash, so the volume entry is not a valid list item.
- The Postgres 18+ image expects the mount at `/var/lib/postgresql`, but 17 expects it at `/var/lib/postgresql/data`.

### Planned design (from the specs)

| Concern   | Current plan                                                                                                                                                                                                             | Where              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| Ingestion | Per-board fetch, 24 h freshness, lease, upsert on `(external_source, external_id)`, close only after a _successful_ fetch                                                                                                | 01 §4, 04 §2, T1.6 |
| V1 search | Synchronous: refresh stale boards within 12 s, filter, rules score, top N, nothing persisted                                                                                                                             | 01 §4, D15         |
| V2        | Profile (onboarding answers), saved searches with `criteria_hash`, one active search per user (D39), Applications created on save                                                                                        | 04 §4, v2 plan     |
| V3        | 04:00 board refresh, 06:00 search run grouped by `criteria_hash` → `search_runs` (shared) → `user_searches` → `job_searches` (top N with score) → `applications` (`ranked`) → `notifications`. Sweeper instead of outbox | 01 §5, D21, 04 §6  |
| V5        | Profile/CV embedding, `job_embeddings` with `content_hash`, hybrid score on `Application.match_score`, LLM rerank of top 20                                                                                              | 01 §6, 04 §8       |

### Strengths

- Ingestion is already separate from users. Provider calls scale with **boards, not users or searches**. This is the most important property, and the proposal's main worry about Stage A/B is already handled.
- A failed fetch never closes jobs (01 §4 step 4).
- Correctness comes from database constraints, not from assuming exactly-once delivery.
- A strong YAGNI discipline: tables arrive in the version that needs them.

### Weaknesses and contradictions found

1. **Shared SearchRuns barely share anything.** The hash covers the _full_ criteria: roles, location, work mode, years, salary floor, period, currency and skills. Two real users rarely match on all of these. With skills alone (up to 15, sorted), the number of distinct hashes is close to the number of saved searches. V3 builds three tables and a grouping step for a saving close to zero.
2. **What we'd share is cheap anyway.** Rules scoring is pure CPU over a small catalogue (assumption: 2k–10k open jobs). The expensive parts are the per-search catalogue read and, in V5, per-user LLM calls. Neither is shared by criteria hashing.
3. **`Application` mixes two concepts.** `pending`, `ranked`, `expired` and `error` describe a _system recommendation_. `applied`, `user_withdrew` and `company_rejected` describe the _user's intent_. Consequences:
   - A V3 run creates an Application row for every surfaced job.
   - There is one `match_score` per (user, job), but a job surfaced by two saved searches has two different rules scores. In V5 the column is ambiguous.
   - `user_search_id` records only the first run that surfaced the job.
4. **Profile and saved-search criteria overlap.** `profiles` holds roles, location, work mode, salary and skills, which are the same fields as criteria. D39 handles this with "save as new search". In V5, the profile needs to describe the _candidate_ (CV, skills, experience) and the search the _target_. The current V2 profile is really "default criteria".
5. **Inactive searches in V3 are undecided** (D39). The proposal assumes "multiple active saved searches". D39 allows at most one _active_ search but many _enabled_ ones. These two meanings need reconciling before V3.
6. **Storage grows without limit.** Jobs are kept forever with full `description_text`. V5 adds an embedding per job (about 4 KB at 1024 dimensions). On Neon's small tiers this, not compute, becomes the first cost limit (see §F).
7. **Time-gap coordination is implicit.** V3 assumes refresh (04:00) finishes before search (06:00). That is reasonable, but nothing records whether ingestion was complete, so a slow or failed refresh shows up only as stale boards.

---

## B. Proposal evaluation

| #   | Proposal                                                                   | Verdict                                        | Reasoning                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | -------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Ingestion separate from matching, fan-out per employer (Stage A/B)         | **Adopt — already planned**                    | Same as D21. Keep the board, not a batch of employers, as the unit of work: one board per message keeps retries and DLQ entries meaningful.                                                                                                                                                                                                                                                                  |
| 2   | `IngestionRun` table with completion tracking                              | **Defer; lighter alternative**                 | Matching doesn't need a barrier. It reads whatever is fresh and records `partial_coverage`. Instead, add `run_date` as the correlation ID on every message and log line, plus a 05:55 "refresh health" log/metric (boards fresh vs stale). Add a table only if beta operations need history.                                                                                                                 |
| 3   | Step Functions to coordinate                                               | **Reject for now**                             | Cheap, but it adds a second orchestration model, IAM, and Terraform surface for a two-step daily job. The time gap plus a sweeper (D21) is enough when recovery is measured in minutes. Revisit if the pipeline grows past ~4 dependent stages.                                                                                                                                                              |
| 4   | `SearchDefinition` entity + canonical hash + unique constraint             | **Reject the table; keep the hash**            | `saved_searches.criteria_hash` already gives canonical identity. A separate table adds a join, find-or-create races and orphan clean-up, and the hash already guarantees uniqueness. The canonicalisation rules (ordering, duplicates, casing, enums, nulls) are already specified (04 §9). Geographic aliases aren't needed because location is a fixed key list (D05).                                     |
| 5   | Broad candidate groups (option C)                                          | **Reject**                                     | Saves rules scoring, which is cheap, at the cost of a second abstraction and harder reasoning about "why did/didn't I see this job". A SQL pre-filter gives the same narrowing per search (see §C).                                                                                                                                                                                                          |
| 6   | `SearchRunJob` (persist every candidate)                                   | **Reject**                                     | Storing every candidate per run per search grows as searches × catalogue × days. Persist only _matches_ (above a threshold) as `job_matches` rows that are upserted.                                                                                                                                                                                                                                         |
| 7   | Separate `JobMatch` from `Application`                                     | **Adopt (modified)** — decide before V2 T10.1  | Fixes weakness 3. `job_matches` is keyed by (saved search, job). `applications` is keyed by (user, job) and created only when the user acts. Changes the D16 status list, so it is the owner's decision (§I-1).                                                                                                                                                                                              |
| 8   | Historical ranking snapshots separate from latest JobMatch                 | **Defer**                                      | Not required by any beta question. `first_matched_at`, `last_matched_at` and `criteria_version` on `job_matches` cover "new since yesterday" and debugging. Add a snapshot table if the V5 evaluation needs it.                                                                                                                                                                                              |
| 9   | One matching task per SavedSearch                                          | **Adopt (modified)**                           | Each SavedSearch is the unit of _idempotency_ (one `match_runs` row). SQS messages _batch_ up to 25 searches so the catalogue delta is loaded once per invocation.                                                                                                                                                                                                                                           |
| 10  | Matching runs without ingestion (on profile/search change)                 | **Adopt**                                      | Natural once matching reads only from the database. Rescoring after a change is the same function with `mode = full` instead of `incremental`.                                                                                                                                                                                                                                                               |
| 11  | SavedSearch versioning by new rows                                         | **Reject; use an in-place `criteria_version`** | New rows break foreign keys (notifications, matches, applications' provenance), scatter history, and complicate deletion. A stable row plus an integer `criteria_version`, bumped when the hash changes, gives stale-message detection and "scored with version N" provenance. A `saved_search_revisions` audit table can come later. D39's user-visible "Save as new search" is a product choice and stays. |
| 12  | Profile version + embedding regenerated on content change                  | **Adopt in V5**                                | Add `profiles.version`. Embed when the hash of the embedded text changes. Rescore enabled searches incrementally, by reusing cached similarity and rescoring only rules and similarity, not the LLM.                                                                                                                                                                                                         |
| 13  | Separate SavedSearch embedding                                             | **Adopt in V5, provisionally**                 | A profile embedding describes the past. A short "target" text (roles + skills + seniority) per search covers career changes and searches for different roles. It costs one embedding per criteria change, which is negligible. Weighting is decided by the V5 evaluation set.                                                                                                                                |
| 14  | Mandatory vs missing vs confirmed incompatibility                          | **Adopt — consistent with 01 §2.7**            | Exclude only _confirmed_ conflicts with fields the user marked as must-have. Unknown values lower the rank and appear in "Missing information".                                                                                                                                                                                                                                                              |
| 15  | Embeddings in a separate async step                                        | **Adopt (modified)**                           | A pull-based embed job: after refresh, select jobs where `job_embeddings.content_hash` ≠ `jobs.content_hash`, embed in batches, upsert. No extra event type, safe to re-run, no outbox needed.                                                                                                                                                                                                               |
| 16  | Transactional outbox                                                       | **Reject — keep the sweeper (D21)**            | The sweeper's state lives in the database (`match_runs.status`, leases). If publishing fails after commit, the work is re-enqueued within 30 minutes.                                                                                                                                                                                                                                                        |
| 17  | Cross-source vacancy identity                                              | **Defer**                                      | Each curated company normally has one board. Unique `(external_source, external_id)` is correct. If a company has two boards, collapse duplicates _at display_ by (company, normalised title, location). Never merge rows.                                                                                                                                                                                   |
| 18  | Application statuses Saved/Applied/Interviewing/Offered/Rejected/Withdrawn | **Owner decision (§I-1)**                      | Conflicts with the owner's D16 list. With the split, Application holds only user statuses, so `interviewing` and `offered` could be added cheaply.                                                                                                                                                                                                                                                           |
| 19  | Approximate nearest-neighbour index                                        | **Defer**                                      | Exact cosine over the _candidate set of one search_ (hundreds to a few thousand rows after the SQL pre-filter) is fast. An HNSW index helps global top-k, which we don't do. Add it past ~100k embedded open jobs or when p95 exceeds a target.                                                                                                                                                              |

---

## C. Recommended architecture

### V1 (unchanged)

Synchronous search as in 01 §4. No new tables. Optional and cheap: give each job a `content_hash` (SHA-256 of title, location text, description and salary) at upsert from V1. This makes "changed since" queries and V5 embeddings trivial. Adding it later is also easy (computed on the next fetch), so it stays optional.

### V2 (one schema change if §I-1 is accepted)

`applications` holds only user intent: `saved`, `applied`, `user_withdrew`, `company_rejected` (plus optional `interviewing`, `offered`). Triage state (`dismissed`, `opened`) is per user and job. It lives either on the same row (`review_state`) or on `job_matches` from V3; see §I-2. Everything else in the V2 plan stands.

### V3 components

| Component                   | Responsibility                                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scheduler** (EventBridge) | 04:00 `board-refresh`, 06:00 `match-day`, sweeper every 30 min                                                                                                                                                                                    |
| **Coordinator Lambda**      | Refresh: enqueue `board.fetch.requested` for stale enabled boards. Match day: `INSERT … ON CONFLICT DO NOTHING` one `match_runs` row per enabled saved search for `run_date`, then enqueue `match.batch.requested` messages of ≤ 25 run IDs       |
| **Fetch worker**            | Unchanged from 01 §5: lease, fetch, normalise, upsert, close, update `content_hash`                                                                                                                                                               |
| **Match worker**            | For each run in the batch: claim the lease, load the saved search and `criteria_version`, load candidate jobs (incremental or full), filter, score, upsert `job_matches`, create one Notification if there are new matches, mark the run complete |
| **Push worker**             | Unchanged                                                                                                                                                                                                                                         |
| **Sweeper**                 | Re-enqueue `pending` runs, reclaim expired leases, re-enqueue stale boards                                                                                                                                                                        |
| **On-demand rescore**       | When search criteria (V2+) or profile (V5) change, enqueue `match.rescore.requested` (`savedSearchId`, `criteriaVersion`). Same match code, `mode = full`, never notifies                                                                         |

### Candidate selection (replaces SearchDefinition)

```sql
-- incremental (daily): jobs new or changed since this search was last matched
SELECT id, title_tokens, location_scope, location_places, work_mode,
       salary_min, salary_max, salary_currency, salary_period, skill_terms
FROM jobs
WHERE closed_at IS NULL
  AND location_scope <> 'non_uk'
  AND updated_at > :last_matched_at          -- omitted in full mode
  AND (:work_mode_any OR work_mode = ANY(:allowed_work_modes));
```

Descriptions are **not** read when matching. At ingestion, the fetch worker extracts `title_tokens` and `skill_terms` (text[]) once. This keeps each read small. It is the single biggest cost lever (§F).

### Database relationships

```mermaid
erDiagram
  companies ||--o{ company_boards : has
  company_boards ||--o{ jobs : lists
  companies ||--o{ jobs : employs
  users ||--|| profiles : has
  users ||--o{ saved_searches : owns
  saved_searches ||--o{ match_runs : "one per day"
  saved_searches ||--o{ job_matches : produces
  jobs ||--o{ job_matches : "matched in"
  match_runs ||--o{ job_matches : "last updated by"
  users ||--o{ applications : tracks
  jobs ||--o{ applications : "acted on"
  users ||--o{ notifications : receives
  saved_searches ||--o{ notifications : "about"
  notifications ||--o{ notification_deliveries : "sent via"
  users ||--o{ push_subscriptions : has
  push_subscriptions ||--o{ notification_deliveries : receives
  jobs ||--o| job_embeddings : "V5"
  profiles ||--o| profile_embeddings : "V5"
  saved_searches ||--o| search_embeddings : "V5"
```

### Search execution lifecycle

1. `match_runs` row: `pending` → `processing` (lease 5 min) → `complete` | `error`.
2. The worker checks `saved_searches.is_enabled` (and, per §I-3, whether it is active) and `criteria_version`. If the search is disabled or deleted, it marks the run `complete` with `skipped = true`.
3. It upserts `job_matches ON CONFLICT (saved_search_id, job_id) DO UPDATE` with score, reasons, `last_matched_at` and `last_match_run_id`. `first_matched_at` is never overwritten. User triage state is never touched.
4. New matches are those with `first_matched_at = now()`. If there are any, it inserts a notification with dedupe key `saved-search:{id}:{runDate}` **in the same transaction** as the run completion. Then it enqueues the push message.

### Message contracts

All messages have the same envelope: `eventId`, `eventType`, `schemaVersion`, `occurredAt`, `correlationId` (= `daily:{runDate}` or `rescore:{uuid}`). They carry no personal data, and workers reload state from the database.

| Event                         | Payload                                    | Idempotency                                                             |
| ----------------------------- | ------------------------------------------ | ----------------------------------------------------------------------- |
| `board.fetch.requested`       | `boardId`                                  | Board lease + 24 h freshness                                            |
| `match.batch.requested`       | `matchRunIds[]` (≤ 25)                     | Per-run lease and status; partial batch failure reports only failed IDs |
| `match.rescore.requested`     | `savedSearchId`, `criteriaVersion`         | Ignored if `criteriaVersion` < current; upserts are idempotent          |
| `notification.push.requested` | `notificationId`                           | UNIQUE (`notification_id`, `push_subscription_id`)                      |
| _(V5)_ embed job              | none: pull-based (`content_hash` mismatch) | Upsert on `job_id` + hash                                               |

### Notification flow

There is one notification per saved search per UTC day when it has new matches (D07, unchanged). The notification history is persisted (it already is: `notifications`). Push delivery is retried independently of matching.

### Failure handling

| Failure                           | Behaviour                                                                                                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duplicate or out-of-order message | Run lease + status check. `criteria_version` check for rescore. Upserts are idempotent                                                                                           |
| Worker timeout mid-batch          | Lease expires. The sweeper re-enqueues. Already-completed runs in the batch are skipped                                                                                          |
| Provider 429/5xx                  | Unchanged (01 §7). Board stays stale. Matches note partial coverage                                                                                                              |
| Refresh not finished at 06:00     | The match reads what's fresh. `match_runs.partial_coverage` is recorded. Jobs fetched later are picked up incrementally the next day (or by an optional 08:00 catch-up schedule) |
| Event publish fails after commit  | Run stays `pending`, and the sweeper re-enqueues within 30 min                                                                                                                   |
| Embedding or LLM failure (V5)     | Fall back to rules (+ cached similarity). `scoring_method` records which was used. The pull-based embed job retries next cycle                                                   |
| Neon connection exhaustion        | Pooled URL. Reserved concurrency on the match worker (start at 5) and SQS `maximumConcurrency` on the event source mapping. Fetch concurrency ≤ 4 per provider (D11)             |
| Poison message                    | Three receives, then the DLQ. Alarm on DLQ depth > 0. Rehearsed replay runbook (already in V3)                                                                                   |

---

## D. Diagrams

### Daily ingestion and matching pipeline

```mermaid
sequenceDiagram
  autonumber
  participant EB as EventBridge
  participant C as Coordinator
  participant FQ as fetch queue
  participant F as Fetch worker
  participant MQ as match queue
  participant M as Match worker
  participant DB as Neon Postgres
  participant PQ as push queue
  EB->>C: 04:00 board-refresh (correlationId daily:runDate)
  C->>DB: select enabled boards not fresh
  C->>FQ: board.fetch.requested × boards
  FQ->>F: boardId
  F->>DB: claim lease, upsert jobs, close removed, set content_hash
  EB->>C: 06:00 match-day
  C->>DB: insert match_runs (saved_search, run_date) on conflict do nothing
  C->>MQ: match.batch.requested (≤ 25 runIds)
  MQ->>M: batch
  M->>DB: claim run lease, load search + candidate delta
  M->>DB: upsert job_matches, insert notification, complete run (one txn)
  M->>PQ: notification.push.requested
```

### Profile update lifecycle (V5)

```mermaid
flowchart TD
  A[User edits profile or uploads CV] --> B[Save profile, version += 1]
  B --> C{Embedded text hash changed?}
  C -- no --> D[Done: rules-only fields re-applied at next run]
  C -- yes --> E[Re-embed profile]
  E --> F[Enqueue match.rescore.requested per enabled search]
  F --> G[Full rescore: rules + similarity; LLM only for uncached top candidates]
  G --> H[Upsert job_matches; no notification; applications untouched]
```

### SavedSearch update lifecycle

```mermaid
flowchart TD
  A[User edits saved search] --> B{Criteria hash changed?}
  B -- no, rename/pause only --> C[Update row; no rescore]
  B -- yes --> D[Update criteria, hash, criteria_version += 1 in one txn]
  D --> E[Enqueue match.rescore.requested with criteria_version]
  E --> F{Message version = current?}
  F -- older --> G[Drop as stale]
  F -- current --> H[Full rescore against existing catalogue]
  H --> I[Upsert job_matches; mark matches not re-found as stale]
  I --> J[Applications and notifications history unchanged]
```

### Failure and retry handling

```mermaid
flowchart LR
  Q[SQS message] --> W[Worker]
  W -->|success| OK[Delete message]
  W -->|transient error| R[Report item failure]
  R -->|receive count < 3| Q
  R -->|receive count = 3| DLQ[DLQ + alarm]
  DLQ -->|runbook replay| Q
  S[Sweeper every 30 min] -->|pending runs, expired leases, stale boards| Q
```

---

## E. Database changes (V2–V5; none in V1)

| Change                                                             | Version               | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jobs.content_hash` char(64)                                       | V1 (optional) or V3   | SHA-256 of title + location text + description + salary fields                                                                                                                                                                                                                                                                                                                                                                                           |
| `jobs.title_tokens`, `jobs.skill_terms` text[]                     | V3                    | Extracted once at ingestion by the shared domain functions. GIN index only if pre-filtering by them proves useful                                                                                                                                                                                                                                                                                                                                        |
| `applications` status enum                                         | V2 (if §I-1 accepted) | Remove `pending`, `ranked`, `expired`, `error`. Keep user statuses. `match_score`, `scoring_*` and `user_search_id` move to `job_matches`                                                                                                                                                                                                                                                                                                                |
| `saved_searches.criteria_version` integer NOT NULL default 1       | V2 or V3              | Bumped in the same transaction as a criteria/hash change                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Drop from plan:** `search_runs`, `user_searches`, `job_searches` | V3                    | Replaced by the two tables below                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `match_runs`                                                       | V3                    | `id` uuid PK; `saved_search_id` FK CASCADE; `run_date` date; `kind` (`daily`, `rescore`); `criteria_version`; `status` (`pending`, `processing`, `complete`, `error`); `lease_expires_at`; `partial_coverage`; `new_match_count`; `error`; timestamps. **UNIQUE (`saved_search_id`, `run_date`) WHERE `kind = 'daily'`**; index (`status`, `lease_expires_at`) for the sweeper                                                                           |
| `job_matches`                                                      | V3                    | PK (`saved_search_id`, `job_id`); `job_id` FK RESTRICT; `last_match_run_id` FK SET NULL; `criteria_version`; `profile_version` (V5); `rules_score`, `similarity` (V5), `llm_score` (V5), `final_score` smallint; `reasons`, `missing_information` text[]; `scoring_method`, `scoring_version`; `status` (`active`, `stale`, `expired`); `first_matched_at`, `last_matched_at`. Index (`saved_search_id`, `status`, `final_score` DESC); index (`job_id`) |
| `notifications` etc.                                               | V3                    | Unchanged from 04 §6                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `profiles.version`, `search_embeddings`, `llm_rerank_cache`        | V5                    | Rerank cache key: (`profile_version`, `saved_search_id`, `criteria_version`, `job_id`, `job_content_hash`, `prompt_version`)                                                                                                                                                                                                                                                                                                                             |
| Retention                                                          | V3/V5                 | Null `jobs.description_text` 90 days after `closed_at` (keep metadata). Delete `job_embeddings` of closed jobs. Delete `job_matches` with `status ≠ active` and no Application after 60 days. Delete `match_runs` after 90 days                                                                                                                                                                                                                          |

**Indexes for core queries:** `jobs (updated_at) WHERE closed_at IS NULL` (incremental candidates); the existing `jobs (board_id) WHERE closed_at IS NULL`; `saved_searches (user_id) WHERE is_enabled`; `applications UNIQUE (user_id, job_id)` (already planned). No vector index until the threshold in §B-19.

**Migration strategy:** every change lands in the version that needs it. Before V2 data exists, the `applications` enum change is free. After V2 launches, it becomes an expand–migrate–contract change (add a `job_matches` table, copy `ranked` rows, then narrow the enum). This is the main reason to decide §I-1 now.

---

## F. Scalability and cost assessment

**Every figure is an illustrative order of magnitude from the assumptions below. None is confirmed. Verify provider and Neon prices before V3 and V5.**

Assumptions: 50 boards at 10–100 users, 150 at 1,000, 300 at 10,000. An average of 50 open jobs per board. 5% of the catalogue new or changed per day. 1.5 enabled saved searches per user. A match row is about 0.5 KB. The scoring columns of a job (no description) are about 0.5 KB. A description is about 5 KB. 1024-dimension float embeddings are about 4 KB.

| Per day                                                              | 10 users | 100    | 1,000  | 10,000                         |
| -------------------------------------------------------------------- | -------- | ------ | ------ | ------------------------------ |
| Open jobs (catalogue)                                                | 2.5k     | 2.5k   | 7.5k   | 15k                            |
| Provider requests                                                    | 50       | 50     | 150    | 300                            |
| Saved searches matched                                               | 15       | 150    | 1.5k   | 15k                            |
| Match Lambda invocations (batch 25)                                  | 1        | 6      | 60     | 600                            |
| DB read, **current plan** (full catalogue + descriptions per search) | 0.1 GB   | 0.8 GB | 8 GB   | 80 GB                          |
| DB read, **recommended** (incremental, no descriptions)              | ~1 MB    | ~1 MB  | ~10 MB | ~40 MB*                        |
| New `job_matches` rows (≈ 3 per search)                              | 45       | 450    | 4.5k   | 45k                            |
| Job embeddings (new/changed jobs, V5)                                | ~125     | ~125   | ~375   | ~750                           |
| LLM calls, naive (top 20 per search per day)                         | 300      | 3k     | 30k    | 300k                           |
| LLM calls, recommended (new candidates only, cap 5/search, cached)   | ≤ 75     | ≤ 750  | ≤ 7.5k | ≤ 75k, plus a daily global cap |

\* Loaded once per batch of 25 searches: 600 × the ~750-job delta × 0.5 KB.

What this shows:

- **Provider calls never grow with users.** This is already true in the current design.
- **Database reads are the first real limit.** Under the current plan, egress alone at 1,000 users would likely exceed small Neon tiers. Incremental matching and leaving descriptions out reduce reads by about 1,000×. Criteria hashing would not help, because hashes rarely match (§A-1).
- **LLM tokens are the dominant V5 cost.** Even the recommended path at 10,000 users would exceed £10–20/month for any non-trivial model. **D10's budget fits roughly the 10–1,000 user range.** Beyond that, either the LLM rerank becomes opt-in or rate-capped, or the budget changes. The owner decides this before V5 (§I-5).
- **Lambda and SQS stay in free-tier territory** at every scale shown.
- **Storage:** about 0.5 GB per year of new job rows with descriptions at 1,000 users (more at 10,000), plus about 0.3–1 GB per year of embeddings without retention. The retention rules in §E keep the working set small.

---

## G. Implementation roadmap

Ordered by dependency. Only phase 0 affects the near term.

### Phase 0 — decisions before V2 schema work (no code)

- **Objective:** settle §I-1 to §I-3 so the V2 migrations don't need reworking.
- **Files:** decision register (D16, D39 and new entries), 04 §4–§6, v2 plan T10.1–T10.5.
- **Acceptance criteria:** decisions are recorded, and the V2 tickets are updated before T10.1 starts.
- **Risk:** low. Postponing it costs an expand–migrate–contract migration later.

### Phase 1 — V1 as planned

- **Changes:** none required. Optionally, `content_hash` in T0.2/T1.6.
- **Testing:** as planned. If the hash is added, a unit test that the hash is stable across key order and whitespace normalisation.

### Phase 2 — V2 with the JobMatch/Application split (if accepted)

- **Files:** `lib/domain` transitions, `lib/applications`, `db/` schema.
- **Changes:** user-only statuses. Applications created on save, status change or (per §I-2) dismiss. `saved_searches.criteria_version`.
- **Acceptance criteria:** no system status exists on `applications`. A criteria change bumps the version in the same transaction. Saving the same job from two searches gives one Application.
- **Tests:** transitions unit tests; integration tests for UNIQUE (`user_id`, `job_id`) and version bumping.
- **Risk:** the tracker has to show "expired" when a job closes. Derive it from `jobs.closed_at` instead of storing it.

### Phase 3 — V3 simplified pipeline

- **Files:** `workers/{coordinator,fetch,match,push}`, `packages/{domain,db,events}`, `infrastructure/terraform`.
- **Changes:** `match_runs` and `job_matches`, incremental candidate query, ingestion-time `title_tokens`/`skill_terms`, batch messages, rescore message, sweeper, notification in the completion transaction.
- **Acceptance criteria:**
  - 100× duplicate delivery gives one `match_runs` completion, unchanged `job_matches` and one notification.
  - A stale `criteria_version` message is dropped.
  - Disabled searches are skipped.
  - Daily reads exclude `description_text` (verified by a query-log test).
  - Coordinator crash recovery works through the sweeper.
- **Tests:** integration tests against real Postgres for each of the above; fixed clock; partial batch failure; a DLQ replay drill.
- **Risk:** drops the "shared run across users" portfolio story. The replacement story, a cost analysis with measured egress before and after, is arguably stronger evidence.

### Phase 4 — V4 unchanged, plus retention jobs and Neon egress alarms

### Phase 5 — V5 profile matching

- **Changes:** pgvector, pull-based job embedding, profile and search embeddings, hybrid score on `job_matches`, rerank cache with per-search and global daily caps, evaluation set comparing rules, hybrid and hybrid + LLM.
- **Acceptance criteria:**
  - No LLM call for a (profile version, criteria version, job hash) that has already been scored.
  - Global token cap enforced.
  - Rules fallback is recorded in `scoring_method`.
  - Hybrid beats rules on precision@10 and nDCG@10.
- **Risk:** search embeddings may add nothing. The evaluation set decides, so keep the weight configurable and start it at 0.

---

## H. Documentation impact (after approval)

| Document                                  | Change                                                                                                                                                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md` (register)                    | Amend D15 (no shared SearchRun in V3), D16 (status split), D21 (new events, match worker batching), D39 (V3 treatment of active vs enabled). New entries for incremental matching, retention and the LLM budget cap |
| `01_Technical_Design_Document.md`         | §1 V3 bullet, §2.5 "reuse expensive work", §5 rewritten, §6 score owner row, §9 trade-offs                                                                                                                          |
| `02_System_Architecture_Diagrams.md`      | Replace V3 sequence and queue diagrams                                                                                                                                                                              |
| `04_Database_Schema_and_Data_Model.md`    | §1 enums, §4 `applications`, §5 status rules, §6 tables, §8 V5, retention, §10 migration order                                                                                                                      |
| `05_API_Specification.md`                 | §5 applications statuses, §7 events                                                                                                                                                                                 |
| `06_Implementation_Roadmap.md`            | V3 checklist and "done when", V5 cost caps                                                                                                                                                                          |
| `07` testing, `08` budget, `09` retention | New V3 idempotency cases, egress alarms, retention periods                                                                                                                                                          |
| `docs/plans/v2-sprint-plan.md`            | T10.1–T10.5 and T10.2 `PUT` defaults                                                                                                                                                                                |
| `docs/design/03`, `03_UI_UX`              | Tracker statuses, `/signals` reading `job_matches`                                                                                                                                                                  |
| `CLAUDE.md`                               | Domain vocabulary: replace SearchRun/UserSearch/JobSearch with MatchRun/JobMatch; update the Application row                                                                                                        |

---

## I. Open decisions for the owner

| #   | Decision                                                    | Options and consequences                                                                                                                                                                                        | Recommended default                                                                                                     |
| --- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | **Split JobMatch from Application?** (affects V2 now)       | **a)** Keep D16: one table, simpler V2, but V3 creates a row per surfaced job and `match_score` is ambiguous across searches. **b)** Split: V2 `applications` holds only user statuses; V3 adds `job_matches`   | **b)**, decided before T10.1                                                                                            |
| 2   | Where does triage (`dismissed`, `opened`) live?             | **a)** On `applications` (per user and job: dismissing hides the job in every search, but creates an Application row). **b)** On `job_matches` (per search: a job dismissed in one search reappears in another) | **a)**: dismissing a company's role once should be enough                                                               |
| 3   | Which searches does V3 run daily? (D39 left this open)      | **a)** Only the active search. **b)** All enabled searches. The proposal assumes many active searches                                                                                                           | **b)**: "active" is only the default for the search UI; `is_enabled` controls scheduling. Cost is linear and small (§F) |
| 4   | Add `interviewing` / `offered` statuses?                    | Cheap after the split. Extends the tracker UI                                                                                                                                                                   | Add only if V2 beta testers ask                                                                                         |
| 5   | LLM budget at scale                                         | **a)** Keep £10–20 and cap LLM calls globally (quality degrades gracefully to hybrid). **b)** Raise the budget with users. **c)** LLM only for opted-in users                                                   | **a)** for the beta; revisit at V5 evaluation                                                                           |
| 6   | Profile vs search fields in V5                              | Move skills and years of experience to the profile (candidate) while roles, location, work mode and salary stay on the search (target)?                                                                         | Defer to V5. No change before then; rules ranking needs both on criteria                                                |
| 7   | Keep the "shared run across users" story for the portfolio? | If kept for learning value, it costs three tables for about 0% saving                                                                                                                                           | Drop it; document the cost analysis instead                                                                             |
| 8   | Add `jobs.content_hash` in V1?                              | Tiny now, also easy later                                                                                                                                                                                       | Optional; I lean towards adding it in T1.6                                                                              |

---

## Final recommendation

**Adopt now:** nothing changes in V1. Decide §I-1 to §I-3 before the V2 `applications` migration.

**Adopt for V3:** keep ingestion as planned. Replace shared criteria-hash SearchRuns with per-saved-search `match_runs` and `job_matches`. Use incremental, description-free candidate reads, batched SQS messages, `criteria_version` for stale-message protection, and the existing sweeper and DLQ model.

**Adopt for V5:** pull-based job embeddings, profile and per-search embeddings, rerank of new candidates only with a cache and caps, and retention for closed jobs.

**Defer or reject:** SearchDefinition table, overlapping-search groups, SearchRunJob, IngestionRun table, Step Functions, outbox, SavedSearch row versioning, cross-source merging, ANN indexing.

**Why:** provider calls already scale with boards, not users. What scales with users is database reads and LLM tokens. Incremental matching and caching address those. Search deduplication does not, and it would add three tables and a coordination step to save work that costs milliseconds.
