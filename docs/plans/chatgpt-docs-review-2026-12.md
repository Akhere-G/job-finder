# Review of ChatGPT's architecture documentation update

**Status:** Accepted by the owner on 1 December 2026 and applied, with one change: the old table names `companies`, `company_boards` and `board_token` are kept (P5 is therefore resolved without renames; D55).
**Date:** 1 December 2026 · **Reviewer:** Claude · **Scope:** every file under `docs/` and `CLAUDE.md` changed on 1 December 2026 between 00:22 and 01:37, compared with the approved brief ("Update Architecture Documentation and Implementation Roadmap") and the owner's two answers given before the work started:

1. **Phases inside versions.** Keep V1 anonymous, rules-only search. Phases 1–2 are V1, accounts and saved searches are V2, phases 3–6 are V3, and Phase 8 comes later.
2. **Email digest.**

## Verdict

**Accept the architecture. Reject the roadmap restructuring. Restore the spec detail that was lost.**

The target architecture is sound and follows the brief closely: Step Functions, the four business operations, run-scoped JobMatches, independent Applications, conditional batched embeddings and email digests. Several correctness details are better than in my draft ADRs. However:

- ChatGPT applied the option you **didn't** choose: phases _replace_ versions. V1 now contains everything up to email digests.
- The specs were compressed from concrete tables into dense prose, which makes them weaker as a basis for test-first tickets.

## What to keep

| Area                                                 | Why it is good                                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| ADRs 001–010 (ChatGPT's edits)                       | Same decisions, with sharper wording and correct "revisit when" triggers                                     |
| Scheduler timestamp → London date                    | Correct across daylight-saving changes; a duplicate Scheduler delivery maps to one execution name            |
| Complete-snapshot closure                            | Only a validated, complete, unfiltered feed closes jobs; truncated, malformed or rate-limited reads never do |
| No transaction held open during HTTP                 | Correct for Neon's pooled connections                                                                        |
| Separate `embedding_input_hash`                      | A salary-only edit doesn't trigger re-embedding                                                              |
| `202` with `dispatchStatus: "pending"`               | Honest API when the database row committed but the SQS send could not be confirmed                           |
| Distinct `criteria` and `profile` in onboarding      | Matches the brief's Profile-vs-SavedSearch split                                                             |
| Notification "ambiguous acceptance" handling         | The idempotency key and payload identity are kept across retries                                             |
| Vectors as nullable columns on `jobs` and `profiles` | Simpler than separate vector tables; with a clear trigger for splitting later                                |
| `employers` / `employer_job_boards` naming           | Matches the brief, and nothing is implemented yet, so renaming now is cheap                                  |
| Historical documents labelled, not deleted           | `plans/README.md` maps old tickets to phases                                                                 |
| Starting-point table in `06`                         | Accurate, including the Postgres 19 vs 17 Compose mismatch                                                   |

## Problems and recommended edits

### P1 — The roadmap contradicts your answer (must fix)

- **What changed:** D36 is marked "Superseded by roadmap". `06` calls itself the "V1 private-beta roadmap" covering phases 1–7, and the V1 and V2 sprint plans are marked superseded.
- **Effect:** the first thing any tester sees now needs Better Auth, an embedding provider, Terraform, Step Functions, Lambdas, SQS and Resend digests. Before, it needed only Next.js and Neon. That is the scope growth the brief itself warned against. It also delays the V1 beta question ("can a guest find useful jobs?") by months. The 25 open V1 issues become "historical", leaving no actionable backlog.
- **Edit:** reinstate D36 with the mapping you approved:

| Version                           | Phases                               | Contents                                                                                                                                                                                       |
| --------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1 — anonymous discovery          | 1 (without auth), 2, guest part of 4 | Catalogue, three adapters, rules-only guest search, browser saves. Existing issues #2–#26 remain the backlog                                                                                   |
| V2 — accounts and saved searches  | 1 (auth), 4                          | Better Auth, onboarding (criteria + Profile), multiple independent SavedSearches, SearchRun + JobMatch history, on-demand matching **in-process** (rules only), Applications, import, deletion |
| V1.5 — richer criteria            | part of 4                            | Employment type, industry, size, sponsorship (after V2, D36)                                                                                                                                   |
| V3 — daily scouting               | 3, 5, 6                              | Embeddings + hybrid ranking, Step Functions pipeline, SQS on-demand matching, email digests, Terraform                                                                                         |
| V4 — control and maturity         | 7                                    | Digest settings, export, runbooks rehearsed, security, accessibility and cost review, ranking evaluation                                                                                       |
| V5 — evidence-driven improvements | 8                                    | LLM rerank trial, CV upload, ANN index, more providers, adaptive polling                                                                                                                       |

Each version still ends with its own private beta. Phase 7 becomes a gate repeated at the end of each version, not a one-off.

### P2 — Guest search can't fetch stale boards (must fix, follows from P1)

- **What changed:** `05` and `01` say guest search and onboarding "avoid contacting ATS providers". Without the V3 pipeline, V1 data would come only from a manual runner.
- **Edit:** in V1–V2, keep D15's on-request refresh of **stale boards only** (24-hour cache, lease, 12-second deadline, partial coverage). This is per board, not a complete ingestion cycle, so it doesn't conflict with ADR-001. From V3 the daily workflow keeps boards fresh, and requests stop fetching.

### P3 — Spec precision was lost (should fix)

| File            | Before                    | After                   | Lost                                                                                                                     |
| --------------- | ------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `04` data model | ~300 lines, column tables | 50 lines, prose         | Column types, enums, CHECKs, index list, migration order per version, canonical criteria type                            |
| `05` API        | 171 lines                 | 52 lines                | `POST /api/search` request and response examples, 422/429 bodies, endpoint table with versions and auth                  |
| `07` testing    | 107 lines                 | 24 lines                | Numbered scenarios per version, release gates table                                                                      |
| `09` security   | 88 lines                  | 27 lines                | Data inventory table, per-version security gates, ingestion threat table                                                 |
| `06` roadmap    | Checklists + "done when"  | One paragraph per phase | Ticket-sized tasks. Acceptance criteria are not testable (e.g. "Clean setup and known-data upgrades have a tested path") |

**Edit:** restore the tables for every part of the design that didn't change, and add the new entities in the same tabular style:

- `search_runs`, `job_matches` and `notifications` as column tables.
- The worker contract table in `05` is good as it is; keep it.

The test-first workflow (`tdd-workflow`) needs exact constraints to write failing tests against.

### P4 — Concurrency machinery heavier than a 5–10 tester beta needs (should simplify)

ChatGPT added lifecycle generations, fencing tokens on runs, database-generated request order, idempotency receipts for fan-out mutations, a fixed lock order across Profile → SavedSearches → SearchRun, composite FKs between notifications and runs, a seven-state notification status, and stage time budgets propagated into task timeouts. Each is defensible on its own. Together they make V2 much harder to build and test.

**Recommended minimum (enough for correctness):**

- **Runs:**
  - `status` plus `lease_expires_at`, claimed with a conditional `UPDATE`.
  - On completion, recheck `status = active`, `criteria_version` and `profile_version` under `SELECT … FOR UPDATE` on the SavedSearch. A mismatch marks the run `superseded`.
  - `latest_search_run_id` moves only to a newer `requested_at` with current versions.
- **Pause and resume:** "Paused then resumed with a stale run in flight" is already covered by the version check plus `requested_at`. Drop the separate lifecycle generation unless a test shows a gap.
- **Fencing tokens:** keep them on **board leases** only, where a slow HTTP fetch can outlive its lease. Runs finish in seconds.
- **Notification status:** `pending`, `sent`, `failed`, `suppressed`. Store the provider message ID when there is one, and treat a timeout after sending as `failed` with a retry under the same idempotency key.
- **Defer** idempotency receipts and request-order sequences until a real need appears (Phase 8).

### P5 — Renames must reach the issues (should fix)

`companies` → `employers`, `company_boards` → `employer_job_boards`, `board_token` → board identifier, plus a `region` key. Accept the renames, but update issues #2, #5, #9, #10 and #14, and the `CLAUDE.md` vocabulary table, before T0.2 starts. Otherwise the first migration will use the old names.

### P6 — The decision register lost its provenance (should fix)

Rows now say "Retained", "Revised" or "Amended" without recording who decided or why. Rows for D21, D39, D40, D41 and D45 point to later decisions, which is good. **Edit:** restore the "Decided (owner/Claude)" attribution and add a dated note to each revised row, e.g. "Revised 1 Dec 2026 by D47: Step Functions replaces the sweeper".

### P7 — AI processing at sign-up in V1 (fixed by P1)

`01` creates a Profile embedding during onboarding. Under the phases-replace-versions plan, every V1 sign-up sends career text to an AI processor. That needs D09 decided, a processor review and an updated privacy notice before the first beta. With the version mapping in P1, embeddings move to V3, where D08 already requires a privacy-notice update.

### P8 — Smaller issues

- **Digest cost:** Resend's free tier is small (verify current limits). `08` should state the email volume at which a paid plan or one digest per user becomes necessary (ADR-010 already flags it).
- **Readability:** the new prose uses long, multi-clause sentences ("Allocate request order under the SavedSearch write lock, including for scheduled runs…"). Tables and short bullets read better for agents and for you.
- **Missing V1.5:** `06` folds richer filters into Phase 4. Keep V1.5 as its own small release after V2 (D36).

## Recommended next steps

1. Approve or adjust the version mapping in P1.
2. Apply P1–P6 to the docs. I estimate one focused pass, keeping all ADRs.
3. Update GitHub to match:
   - V1 issues #2, #5, #9, #10 and #14 for the renames.
   - Milestones and project items for V2–V5 using the structure below.

## Proposed GitHub structure for V2–V5

Each version gets a milestone and its own GitHub Project view, filtered by a `Version` field. Every issue carries `epic:` and `priority:` labels like V1. Issues are tickets the owner implements test-first, each with acceptance criteria and tests.

**V2 — accounts and saved searches**

- **E6 Accounts foundation:** auth screen design, email sender, Better Auth setup, session helpers and isolation harness.
- **E7 Sign-up and sign-in:** sign-up and sign-in pages, password reset, signed-in navigation.
- **E8 Onboarding and profile:**
  - Profile and SavedSearch schema with canonical criteria and `criteria_version`
  - guest onboarding
  - completing onboarding (Profile + first search + first run)
  - Profile API and `/settings` Profile section
- **E9 Saved searches and runs:**
  - SavedSearch API (active/paused/archived, multiple active)
  - SearchRun and JobMatch schema
  - in-process matching service with supersede checks
  - saved search pages, latest results and run history
- **E10 Saves and tracking:** Applications schema and transitions, Applications API, server-side saves, `/applications` tracker, "Role closed" labels, import of browser saves.
- **E11 Privacy and release:** account deletion, beta metrics, privacy notice for accounts, security pass, production auth configuration, V2 beta readiness.

**V3 — daily scouting**

- **E12 Embeddings:** model decision (D09), pgvector migration, job embedding batches with conditional writes, Profile and search embeddings, hybrid ranking with evaluation set v1.
- **E13 AWS foundation:** Terraform bootstrap (state, OIDC, budgets), Lambda packaging, IAM, secrets, CloudWatch.
- **E14 Daily workflow:** starter and Scheduler, ingestion Map, embedding Map, matching Map, failure policies, reconciliation, execution limits.
- **E15 On-demand matching via SQS:** web-to-SQS dispatch through federated identity, the matching Lambda consumer, a DLQ.
- **E16 Email digests:** notification schema, worker, Resend integration with idempotency, unsubscribe, `/notifications`, DLQ replay drill.
- **E17 V3 beta readiness:** privacy notice for AI processors, cost dashboard, end-to-end staging run.

**V4 — control and maturity**

- **E18 Settings:** global digest preferences, timezone.
- **E19 Data rights:** data export.
- **E20 Protection:** rate limits for authenticated routes.
- **E21 Operations:** runbooks rehearsed, budget alarms, retention jobs.
- **E22 Quality:** accessibility and security review, ranking evaluation report.

**V5 — evidence-driven improvements**

Each item is a spike issue with a measurable trigger. Nothing is built without evidence.

- LLM rerank trial
- CV upload
- approximate vector index
- additional ATS providers
- adaptive polling
- Distributed Map
- cross-source deduplication
- calibrated score display
