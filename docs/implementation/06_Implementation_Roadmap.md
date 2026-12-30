# 06 — Implementation Roadmap (V1–V5)

**Status:** Canonical · **Decisions:** [README](README.md) (D36), [ADRs](adr/README.md) · **Task breakdowns:** [V1 plan](../plans/v1-sprint-plan.md) (GitHub issues #1–#26), [V2 plan](../plans/v2-sprint-plan.md) · **No calendar dates** until a weekly time budget is set.

Releases are what testers see; phases are the engineering work. Each version ends with its own private beta (Phase 7 gate). Phase 8 is optional, evidence-driven work.

## Overview

| Version                               | Phases inside it                                                              | User value                                                                          | Beta question                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **V1** — anonymous discovery          | 1 (data foundation), 2 (catalogue and ingestion), 4a (guest search), 7 (gate) | Guest search → ranked UK shortlist with reasons; browser saves                      | Can a new guest find useful jobs?                                        |
| **V2** — accounts and saved searches  | 1 (accounts), 4b (saved searches and in-process matching), 7                  | Profile, several independent searches with history, saved jobs, application tracker | Will users return and keep several searches?                             |
| **V1.5** — richer criteria            | 4c                                                                            | Employment type, industry, company size, sponsorship                                | Are the extra filters useful?                                            |
| **V3** — daily scouting               | 3 (embeddings), 5 (AWS orchestration), 6 (notifications), 7                   | Fresh results every morning, semantic matching, optional email digests              | Do daily matches arrive reliably, without duplicates, and feel relevant? |
| **V4** — control and maturity         | 7 (hardening)                                                                 | Digest controls, export, trust                                                      | Can users control their data and alerts; can operations recover?         |
| **V5** — evidence-driven improvements | 8                                                                             | Improvements proven by measurement                                                  | Does a proposed change measurably beat the V3–V4 baseline?               |

```mermaid
flowchart LR
  V1 --> V2 --> V15[V1.5] --> V3 --> V4 --> V5
  V2 --> V3
```

V1.5 can be skipped or moved after V3 without blocking it. V3 needs V2's searches, runs and accounts.

## Starting point (1 December 2026)

| Repository evidence                                                                | Effect                                                                                       |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Next.js App Router, React, TypeScript, Tailwind, ESLint, npm starter               | Keep; replace the starter page as V1 screens land                                            |
| Vitest, Testing Library, Playwright, Playwright workflow (PR #27, issue #1 closed) | Done. CI quality gates are issue #4                                                          |
| Dockerfile and Docker Compose (`bf16293`, `34e4a82`)                               | Present. Check that Compose uses Postgres **17** (D02) and the volume path matches; issue #2 |
| Schema, adapters, search, accounts, AWS, notifications                             | Not started                                                                                  |

---

## V1 — anonymous discovery

**Backlog:** GitHub milestone "V1 — anonymous discovery", issues #2–#26 ([V1 plan](../plans/v1-sprint-plan.md)).

### Phase 1 (V1 part) — data foundation

- **Objective.** Database, configuration, CI and the shared domain contracts.
- **Dependencies.** Tooling (#1, done).
- **Tasks:**
  - [ ] Local Postgres 17 in Compose and a `_test` database; Drizzle schema and migrations for `employers`, `employer_boards`, `jobs` (`04` §2) — #2
  - [ ] Validated configuration in `lib/config` — #3
  - [ ] CI pipeline — #4
  - [ ] `NormalisedJob` schema and adapter contract — #5
  - [ ] Criteria schema and UK location classification — #11
- **Acceptance.** Migrations apply from empty; every `04` §2 constraint exists; tests refuse non-`_test` databases; CI fails on a failing test.
- **Tests.** Constraint violations, migrate-from-empty, config validation, canonicalisation.
- **Deliverables.** `db/`, `lib/config`, `lib/domain` criteria and location modules, CI workflow.
- **Constraints.** No AWS, auth or vectors yet.

### Phase 2 — catalogue and ingestion

- **Objective.** One reliable shared catalogue of UK-relevant vacancies ([catalogue](12_Employer_Catalogue.md)).
- **Dependencies.** Phase 1.
- **Tasks:**
  - [ ] Greenhouse (#6), Lever (#7) and Ashby (#8) adapters with recorded fixtures, provider pagination and complete-snapshot validation
  - [ ] Catalogue seed and validation script, starting with 10 verified boards — #9
  - [ ] Board refresh: lease with fencing token, idempotent upsert, `content_hash`, closure only after a complete snapshot, reopen, `consecutive_failures` — #10
  - [ ] Grow to 30+ UK employers — #25
- **Acceptance.** Fresh boards are never fetched again; concurrent refreshes fetch a stale board once; failed, truncated or rate-limited reads close nothing; a complete empty board closes only its own jobs.
- **Tests.** Contract tests on recorded fixtures (complete, empty, malformed, truncated, duplicates); mocked 429, timeout and 500; concurrency with a fixed clock.
- **Deliverables.** `lib/ats`, `lib/jobs`, seed and validation scripts, provider terms review (`12` §8).
- **Constraints.** No user-supplied board URLs; no cross-source merging.

### Phase 4a — guest search

- **Objective.** A guest gets a useful, explained shortlist.
- **Dependencies.** Phase 2.
- **Tasks:**
  - [ ] Hard filters — #12
  - [ ] Rules scorer with reasons and missing information — #13
  - [ ] `POST /api/search` with on-request refresh of stale boards and partial coverage — #14
  - [ ] Layout shell — #15
  - [ ] `/search` — #16
  - [ ] `/jobs` with every state — #17
  - [ ] `/jobs/[jobId]` — #18
  - [ ] Browser saves and `/saved` — #19
  - [ ] Landing and privacy pages — #20
  - [ ] IP rate limiting — #21
  - [ ] Input, output and header guards — #22
- **Acceptance.** Up to 20 ordered results with reasons, freshness and missing information; graceful partial coverage; nothing personal stored.
- **Tests.** Unit tests for the scorer and filters, route tests (200, 422, 429, partial coverage), Playwright journeys with axe.
- **Deliverables.** Guest UI and search API.
- **Constraints.** Rules only (D14); no AI (D08).

### Phase 7 gate — V1 beta

- [ ] Structured logs with request IDs — #23
- [ ] Cloud Run `europe-west1` and Neon deployment, rollback rehearsed — #24
- [ ] Beta readiness with 5–10 UK testers — #26

**V1 is done when** a guest can search, see up to 20 ordered matches with reasons, freshness and missing information, open the employer's posting and save jobs locally; outages and invalid input degrade gracefully; no login is needed.

---

## V2 — accounts and saved searches

**Backlog:** milestone "V2 — accounts and saved searches", GitHub issues #137–#162, project "BuzzScout V2 · Accounts and saved searches" ([V2 plan](../plans/v2-sprint-plan.md), tickets T6–T11).

### Phase 1 (V2 part) — accounts foundation

- **Objective.** Authenticated, isolated user data.
- **Dependencies.** V1 done.
- **Tasks:**
  - [ ] Better Auth with UUIDs, email/password, Google, reset and non-blocking verification (D33)
  - [ ] Resend for auth email (D32)
  - [ ] Session helpers and an isolation test harness
  - [ ] Auth screens and signed-in navigation
- **Acceptance.** Google-only users have no password; sessions store no IP; another user's records return 404.
- **Tests.** Auth flow integration tests with email mocked; isolation harness.
- **Deliverables.** `lib/auth`, `lib/email`, auth pages.
- **Constraints.** Better Auth only; no home-grown credentials.

### Phase 4b — Profile, saved searches and matching

- **Objective.** Several independent searches per user, each with result history, executed by one reusable service.
- **Dependencies.** Accounts foundation.
- **Tasks:**
  - [ ] `profiles`, `saved_searches`, `search_runs`, `job_matches` (`04` §4)
  - [ ] Canonical criteria, hash and `criteria_version` (D42)
  - [ ] `executeSearchRun` in `lib/matching` with claim, supersede check and latest pointer (§6 of `01`, D57), run in-process
  - [ ] Onboarding: guest steps, then career fields, Profile, first search and first run (D31)
  - [ ] Saved search API and pages: create, edit, pause, resume, archive, delete, run now, latest results, run history
  - [ ] Applications: schema, API, server saves, `/applications`, "Role closed", import of browser saves (D16)
  - [ ] Self-service account deletion, beta metrics, privacy notice for accounts
- **Acceptance:**
  - A user can hold several active searches.
  - A criteria edit creates a new run and keeps history.
  - Pausing during a run leaves it `superseded` with no results.
  - The latest pointer never moves backwards.
  - Applications are never created or changed by matching.
- **Tests.** Run claim and supersede races, replay with the same key, conflicting key reuse, tenant isolation for every route, Playwright onboarding → second search → edit → history.
- **Deliverables.** Account features and the matching service ready to be wrapped by a Lambda in V3.
- **Constraints.** Rules scoring only; no AWS; matching service has no Next.js imports.

**V2 is done when** a guest can onboard, sign up without losing answers or saves, keep several independent searches with their run history, track applications manually and delete their account.

---

## V1.5 — richer criteria

**Phase 4c.**

- [ ] Optional employment type, industries, company sizes and sponsorship, with a must-have list
- [ ] Criteria `schemaVersion` 2 with migration of stored criteria
- [ ] Catalogue fields from verifiable sources only

**Done when** the new fields are optional, jobs missing them stay eligible but rank lower, and confirmed conflicts on must-haves exclude jobs.

---

## V3 — daily scouting

**Backlog:** milestone "V3 — daily scouting", issues #163–#190 (tickets T12–T17, `../plans/v3-tickets.json`).

### Phase 3 — embeddings

- **Objective.** Reusable, safely replaceable job, Profile and search embeddings.
- **Dependencies.** V2; D09 decided (model, dimensions, region, price); privacy notice updated (D08).
- **Tasks:**
  - [ ] pgvector extension and embedding columns (`04` §6)
  - [ ] Embedding adapter
  - [ ] `embedding_input_hash`
  - [ ] Batch selection of missing or stale embeddings with conditional writes
  - [ ] Profile and search embeddings created by the matching service
  - [ ] Hybrid scoring with configurable weights
  - [ ] Labelled UK evaluation set (rules vs hybrid)
- **Acceptance.** Unchanged inputs are never re-embedded; a stale task can't overwrite a newer embedding; failed jobs stay eligible; invalid embeddings never enter retrieval; hybrid is at least as good as rules on the evaluation set.
- **Tests.** Input changed mid-batch, model change, provider timeout, closed-job exclusion, fallback to rules.
- **Deliverables.** `lib/embeddings`, evaluation report.
- **Constraints.** No per-job events; minimal career text (D08); daily maximum.

### Phase 5 — AWS orchestration

- **Objective.** Managed daily sequencing with small task boundaries (ADR-002).
- **Dependencies.** Phase 3 and V2's matching service.
- **Tasks:**
  - [ ] Terraform bootstrap: state backend, GitHub OIDC role and budgets
  - [ ] Thin Lambda handlers for the starter, ingestion, embedding, matching and notifications
  - [ ] Step Functions Standard definition: stages A → A2 → B → reconcile, with per-provider inline Maps, concurrency, `Retry` and `Catch`
  - [ ] EventBridge Scheduler at 05:00 Europe/London
  - [ ] `search-run-requests` queue and DLQ, consumed by the same matching Lambda
  - [ ] Web app → SQS through federated credentials (D01)
  - [ ] CloudWatch dashboards and alarms (failed executions, history budget, DLQ depth, embedding backlog)
  - [ ] Move board refresh out of web requests (D15)
- **Acceptance.** A repeated scheduler delivery starts one execution; board and embedding failures follow the `01` §7 policies; scheduled and on-demand matching use one service within the connection budget.
- **Tests.** Terraform and ASL validation, DST dates, duplicate schedule and SQS delivery, stage failure policies, payload and history limits.
- **Deliverables.** Staging AWS environment, runbooks.
- **Constraints.** Inline Map only; no queues between stages; IDs-only payloads.

### Phase 6 — email digests

- **Objective.** Useful, low-noise, opt-in daily digests (ADR-010).
- **Dependencies.** Phase 5.
- **Tasks:**
  - [ ] `notifications`, `notification_jobs` and `notification_deliveries`
  - [ ] `notifications` queue and DLQ
  - [ ] Notification Lambda with eligibility rechecks and new-job detection
  - [ ] Resend with idempotency keys
  - [ ] Signed unsubscribe
  - [ ] `/notifications`, `/signals` and digest settings
  - [ ] `ReconcileNotifications` step
- **Acceptance.** At most one digest per search per London day with only new eligible jobs; failures never roll back results; replays never double-send within the provider's idempotency guarantee.
- **Tests.** Duplicate and concurrent delivery, publish failure after commit, provider timeout after acceptance, opt-out between queue and send, DLQ replay.
- **Deliverables.** Digest pipeline, replay drill evidence.
- **Constraints.** Scheduled runs only; no push; no custom send times.

### Phase 7 gate — V3 beta

- [ ] Staging end-to-end run, from schedule to email
- [ ] Privacy notice for AWS, embeddings and email (D30)
- [ ] Cost dashboard within budget
- [ ] Rehearsed DLQ replay and redrive

**V3 is done when** every active search gets one daily run, results stay fresh without user-triggered provider calls, each search sends at most one digest a day with only new jobs, nothing is duplicated under retry tests, and a DLQ replay has been rehearsed.

---

## V4 — control and maturity (Phase 7 hardening)

**Backlog:** milestone "V4 — control and maturity", issues #191–#197 (tickets T18–T20, `../plans/v4-tickets.json`).

- [ ] Data export (`/api/account/export`)
- [ ] Rate limits for every authenticated route
- [ ] Runbooks rehearsed: provider outage, embedding outage, DLQ replay, database restore, cost spike
- [ ] Budget alarms at £10 and £15, plus pause switches
- [ ] Retention jobs verified (D44)
- [ ] Accessibility and security review; ranking evaluation report

**Done when** users control digests and data, and operations have tested runbooks within budget.

---

## V5 — evidence-driven improvements (Phase 8)

**Backlog:** milestone "V5 — evidence-driven improvements", issues #198–#205 (experiment tickets T21.1–T21.8, `../plans/v5-tickets.json`).

Each item starts as a spike with a measured trigger, a cost and quality comparison and a rollback plan. Nothing is built without evidence.

| Candidate                                            | Trigger                                                        |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| LLM reranking                                        | Evaluation shows hybrid plateauing below target precision      |
| CV upload and richer Profile (experience, education) | Testers ask for it, and evaluation shows a gain                |
| Approximate vector index (HNSW)                      | About 100,000 embedded open jobs, or retrieval p95 over target |
| Distributed Map or child workflows                   | Saved searches near the history budget (ADR-002)               |
| Shared SearchDefinitions                             | Measured duplicate work is material (ADR-008)                  |
| Additional ATS providers, adaptive polling           | Catalogue coverage gaps reported by testers                    |
| Cross-source deduplication                           | Duplicates observed in results                                 |
| Calibrated score display (D17)                       | Evaluation set supports calibration                            |

## Portfolio evidence

| Version | Evidence                                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------- |
| V1      | Search demo, three adapters with contract tests, board-cache hit/miss timings                                                   |
| V2      | Auth data model, tenant-isolation tests, run history and supersede race tests                                                   |
| V3      | Step Functions definition and execution history, Terraform, DLQ replay drill, 100× idempotency test, rules vs hybrid evaluation |
| V4      | Dashboards, cost ledger, incident runbooks, accessibility report                                                                |
| V5      | Experiment write-ups with measured outcomes                                                                                     |

## Next implementation task

**#2 (T0.2) — local Postgres, Drizzle schema and migrations.** Fix the Compose image to Postgres 17 first. The `04` §2 tables keep their V1 names.
