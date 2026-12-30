# 07 — Testing & Quality Assurance Strategy

**Status:** Canonical · **Decisions:** [README](README.md) · **Workflow:** tests first through the `tdd-workflow` skill (`CLAUDE.md`)

Vitest, Testing Library and Playwright are installed (PR #27). Everything else in this document is planned.

## 1. Test levels

| Level         | Used for                                                                                                       | Tools                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Unit          | Pure rules: criteria canonicalisation, location classification, filters, scorer, transitions, digest selection | Vitest, fixed clock and seeds                 |
| Component     | UI states and interactions                                                                                     | Testing Library                               |
| Contract      | ATS adapters on recorded fixtures; email and embedding providers at the HTTP boundary                          | Vitest with mocked `fetch`                    |
| Integration   | Constraints, transactions, races and idempotency against real Postgres (`*_test`, pgvector from V3)            | Vitest + Docker Postgres                      |
| Workflow (V3) | Lambda handler input/output contracts; ASL validated; staging executions                                       | Vitest, Terraform/ASL validation, staging AWS |
| End-to-end    | User journeys and accessibility                                                                                | Playwright + axe                              |

Tests never reach production databases or real providers. External services are mocked at the HTTP or SDK boundary only.

## 2. Scenarios by version

### V1

1. Each adapter maps recorded fixtures (complete, empty, missing fields, HTML with script, duplicates, multiple pages) to `NormalisedJob`; unknown values stay unknown.
2. A truncated, malformed or rate-limited feed closes no jobs; a complete empty board closes only its own jobs; a reappearing job reopens.
3. Fresh boards are never fetched; two concurrent refreshes fetch a stale board once; a commit from an expired lease (stale token) is rejected.
4. `content_hash` is stable for unchanged content; `content_changed_at` moves only on hash change or reopen.
5. Location classification covers each D05 rule; `non_uk` is the only location exclusion.
6. The scorer is deterministic, ties broken by first seen then ID; salary compared only on matching currency and period.
7. `POST /api/search`: 200, 422, 429 and partial-coverage responses match `05` §3; the 12 s deadline returns ready boards.
8. Apply links: only `https:` on allow-listed hosts; descriptions render as text.
9. Playwright: search → results → detail → save → reload `/saved`, at 320 px and desktop, with axe.

### V2

1. Google-only accounts have no password; reset tokens are single-use; sessions store no IP or user agent.
2. User B gets 404 for every route and method on user A's resources (profile, searches, runs, applications).
3. Onboarding creates exactly one Profile, one SavedSearch and one run; a repeat returns 409; the draft survives the Google redirect.
4. A user can hold several active searches; creating one never changes another.
5. A criteria edit increases `criteria_version` and creates a run in the same transaction; a rename doesn't.
6. Run claim: two concurrent executions of one run produce one completion; a duplicate request with the same key returns the same run; a conflicting payload with the same key returns 409.
7. Pausing, archiving or editing during a run leaves it `superseded` with no JobMatches; the latest pointer never moves to an older `requested_at`.
8. A completed run always has its JobMatches (same transaction); history stays readable after newer runs.
9. Applications are created only by user actions; matching never creates or changes one; import twice creates one per job and preserves existing status.
10. Account deletion removes every user-owned row (profile, searches, runs, matches, applications, activity) and leaves shared jobs.
11. Playwright: guest onboarding → sign-up → first results → second search → edit → history → apply status.

### V3

1. Scheduler: a duplicate delivery and both clock-change dates map to one `daily-{date}` execution.
2. Ingestion: one failing board, a whole provider failing and ≥ 50% failing follow the `01` §7 policies; last good data stays; coverage is flagged.
3. Embeddings: an input changed during a batch is not overwritten by the old result; a model change re-selects jobs; failed batches stay eligible; invalid embeddings never appear in retrieval; hybrid falls back to rules.
4. Matching: the same scheduled item replayed returns the existing run; scheduled and on-demand runs of one search can complete in either order without the pointer moving backwards.
5. SQS: the same message delivered 100 times yields one run outcome, one notification and one email; mixed batches retry only failures; poison messages reach the DLQ after 5 receives.
6. Digests: no new jobs → no email; closed, dismissed and applied jobs excluded; a job already notified for the search isn't repeated; opt-out or pause between queue and send suppresses the email; a publish failure after commit is recovered by `ReconcileNotifications`.
7. Email provider timeout after acceptance: a retry reuses the idempotency key.
8. Limits: payload sizes stay IDs-only; a synthetic volume test measures history events per Map item; database connections stay within budget at configured concurrency.
9. Ranking evaluation: rules vs hybrid on the labelled UK set (precision@10, nDCG@10, recall, missing-data cohorts, latency, cost).

### V4–V5

- Export contains every user-owned row and nothing of other users.
- Rate limits on authenticated routes.
- Retention jobs delete exactly what D44 says.
- Runbook drills: provider outage, embedding outage, DLQ replay, database restore.
- V5 experiments: offline evaluation against the V3–V4 baseline before any rollout.

## 3. Release gates

| Gate     | Threshold                                                                                                                                                            |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every PR | Lockfile install, lint, typecheck, unit, contract and integration tests, build, Playwright smoke + axe; from V3 Terraform `fmt`/`validate`/`plan` and ASL validation |
| V1 beta  | All V1 scenarios pass; zero critical axe violations; rollback rehearsed                                                                                              |
| V2 beta  | Tenant-isolation matrix 100%; supersede and replay races pass; deletion verified                                                                                     |
| V3 beta  | Full staging run schedule → email with test recipients; 100× duplicate test; DLQ replay rehearsed; ranking baseline documented; cost within budget                   |
| V4       | Runbooks rehearsed; accessibility and security review complete                                                                                                       |

Completed starter tests do not count as evidence for new flows.
