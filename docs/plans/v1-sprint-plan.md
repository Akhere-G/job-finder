# BuzzScout V1 sprint plan

**Status:** Approved and active. The current target (D36). Aligned on 1 December 2026 with ADR-001, D43 and D55; table names changed on 2 December 2026 to `employers` and `employer_boards`.
**Tickets:** GitHub issues #1–#26 in `Akhere-G/job-finder`, milestone "V1 — anonymous discovery". Source of truth for ticket text: [`v1-tickets.json`](v1-tickets.json).
**Board:** https://github.com/users/Akhere-G/projects/1 (Status: Backlog → Ready → In Progress → In Review → Done).
**Updated:** 24 November 2026 (aligned with the decision register)
**Decisions:** [`../implementation/README.md`](../implementation/README.md) — every "Dnn" below refers to it.
**Sizes:** S = under half a day, M = about a day, L = two to three days. No calendar dates until a weekly time budget is set.

## 1. V1 objective

A UK tech job seeker, without an account, enters a few preferences and gets a ranked shortlist of up to 20 real vacancies from a curated set of employers' public Greenhouse, Lever and Ashby boards. Each result explains why it ranked, what is unknown, where it came from and how fresh it is. They can open the employer's posting and save jobs in their browser.

**Beta question:** can a new guest find useful jobs? (≥ 70% of 5–10 testers complete a search, ≥ 50% mark at least one result useful, no P0/P1 bugs.)

### In scope

1. Curated catalogue of 30+ UK-hiring employers on Greenhouse, Lever and Ashby.
2. Adapters normalising each provider's response to one `NormalisedJob`.
3. Search form: roles, UK location (fixed list), work mode; optional years of experience, salary floor with period and currency, skills.
4. Per-board 24-hour cache: stale boards are fetched on demand, once, under a lease (D15).
5. UK location classification and hard filter (D05).
6. Deterministic rules scorer with reasons and missing information (D14).
7. Results, job detail, saved jobs (browser `localStorage`) and privacy pages, with every required state.
8. Per-IP rate limiting (D11), input caps, security headers.
9. CI, Cloud Run deployment in `europe-west1` (D01), Neon in `aws-eu-west-2` (D02), structured logs.
10. Privacy notice from `11_Privacy_Notice_V1.md` with the controller and contact confirmed in D30.

### Excluded from V1

| Excluded                                                                                             | When                                | Reason                                       |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------- |
| Advanced filters (employment type, industry, size, sponsorship)                                      | V1.5 (after V2, D36)                | Roadmap                                      |
| Accounts, onboarding, profile, saved searches, applications, server-side saves                       | V2                                  | Roadmap                                      |
| Search runs, criteria hash persistence, daily schedules, SQS, Lambda, Terraform, notifications, push | V3                                  | Roadmap; not needed with a board cache (D15) |
| Settings and account deletion; export                                                                | V2; V4                              | Roadmap, D34, D37                            |
| Groq, Bedrock, embeddings, CV upload, profile matching                                               | V5                                  | D14                                          |
| Company watchlist                                                                                    | Not planned                         | D18                                          |
| Percentages, charts, growth figures, timelines, testimonials                                         | Not planned                         | D17, design 04                               |
| Analytics SDK                                                                                        | Not in V1                           | D20                                          |
| Email                                                                                                | Not planned (except V2 auth emails) | D25                                          |
| Monorepo restructure                                                                                 | V3                                  | D22                                          |

## 2. V1 architecture

One Next.js app on Cloud Run; no separate API service.

```
/search form ──► /jobs?criteria ──► POST /api/search
                                      │ validate (Zod) · rate limit (hashed IP, Upstash)
                                      │ load active boards
                                      │ stale (> 24 h)? claim lease → fetch in parallel (12 s deadline)
                                      │   → upsert jobs · close removed jobs · record board status
                                      │ query open jobs → drop non_uk / explicit work-mode conflicts
                                      │ rules scorer → top N with reasons
◄─────────────────────────────────────┘ results + freshness + partialCoverage
/jobs/[jobId] (server component) ── Apply → employer site (new tab)
Save ──► localStorage buzzscout:saved-jobs:v1 ──► /saved
```

### Folder layout

```
app/              routes, layouts, route handlers (HTTP and presentation only)
components/       UI primitives and feature components
lib/domain/       pure: criteria schema, location classification, filters, rules scorer
lib/ats/          greenhouse, lever, ashby adapters → NormalisedJob
lib/jobs/         board refresh (lease, fetch, upsert, close) and job queries
lib/search/       search service: refresh stale boards, filter, score, shape results
lib/rate-limit/   wrapper around Upstash Ratelimit (D58)
lib/config/       validated environment configuration
db/               Drizzle schema, client, migrations, seed
tests/            fixtures, e2e, helpers
```

`lib/domain` imports nothing from Next.js, the database, the network or the environment. Route handlers call services; services call adapters and repositories; UI never imports `db/`.

## 3. Database (V1)

From `04_Database_Schema_and_Data_Model.md` §2: `employers`, `employer_boards` (with `last_successful_fetch_at`, `fetch_lease_expires_at`), `jobs` (with `location_scope`, `location_places`, `closed_at`). UUID primary keys (D04). Enums: `provider`, `work_mode`, `location_scope`, `salary_period`, `fetch_status`. All migrations committed.

## 4. API (V1)

`POST /api/search` only, exactly as `05_API_Specification.md` §3: 200 with `results` and `meta` (`boardsChecked`, `boardsFetchedNow`, `partialCoverage`, `oldestCheckAt`, `requestId`); 413, 422, 429 with `Retry-After`, 502, 503; `Cache-Control: no-store`. Job detail is a server component, not an API route.

## 5. Frontend (V1)

Routes (D03): `/`, `/search`, `/jobs`, `/jobs/[jobId]`, `/saved`, `/privacy`. Visual direction from the mockups (provisional tokens, D28): cream background, ink text, honey-gold primary actions, sage accent. Every data screen has loading, fetching, partial coverage, empty, rate limited, offline and error states with the copy in design 04 §02. No percentages (D17).

## 6. Implementation order (vertical slices)

1. **A — Foundations:** T0.1 → T0.2 → T0.3 → T0.4
2. **B — Search on seeded jobs:** T1.1 → T2.1 → T2.2 → T2.3 → T2.4 (seeded data, no fetching) → T3.1 → T3.2 → T3.3
3. **C — Live data, one provider:** T1.2 (Greenhouse) → T1.5 → T1.6, then T2.4 uses board refresh
4. **D — Remaining providers:** T1.3 (Lever) and T1.4 (Ashby), independent of each other
5. **E — Detail and saves:** T3.4 → T3.5
6. **F — Protection:** T4.1 → T4.2
7. **G — Release:** T3.6 → T5.1 → T5.2 → T5.3 → T5.4

T5.2 (hosting proof of concept) may start any time after slice B to surface hosting problems early.

## 7. Epics, tasks, acceptance criteria and tests

Priority: **P0** V1 can't ship without it · **P1** needed for beta · **P2** nice to have.
Every functional task uses the `tdd-workflow` skill (test author → implementer → reviewer).

### E0 — Foundations

**T0.1 Tooling** · P0 · S · depends: —

- Add Vitest, Testing Library, Playwright (+ @axe-core/playwright), Prettier; scripts `test`, `test:e2e`, `typecheck`, `format`, `format:check`; pin Node 24 LTS (`.nvmrc`, `engines`) (D27).
- **AC:** each script runs; lint, typecheck and build pass; `CLAUDE.md` commands updated.
- **Tests:** one unit test; one Playwright test loading `/`.

**T0.2 Database and migrations** · P0 · M · depends: T0.1

- `docker-compose.yml` with Postgres 17 (dev and `_test` databases); Drizzle ORM, drizzle-kit, `pg`; `db/schema.ts` for §3 (`04` §2: including `employer_boards.region`, `consecutive_failures`, `fetch_lease_token`, `jobs.seniority`, `content_hash` and `content_changed_at`; D43, D55); scripts `db:generate`, `db:migrate`, `db:seed`.
- **AC:** migrations apply to an empty database; every constraint in data model §2 exists; test helpers truncate between tests; tests refuse to run unless the database name ends in `_test`.
- **Tests:** integration tests that violate each unique and check constraint; migrate-from-empty test.

**T0.3 Configuration** · P0 · S · depends: T0.1

- Zod-validated config in `lib/config` (`DATABASE_URL`, `RATE_LIMIT_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (D58), limits from D11, rate-limit timeout 1 s, board freshness 24 h, search deadline 12 s); `.env.example` committed without values; `server-only` imports.
- **AC:** startup fails with a clear message when a required value is missing; no config reaches client bundles; `process.env` read only in `lib/config`.
- **Tests:** unit tests for valid, missing and malformed config.

**T0.4 CI** · P0 · S · depends: T0.1, T0.2

- GitHub Actions on PR: `npm ci` → format check → lint → typecheck → unit → integration (Postgres service) → build → Playwright smoke + axe → `npm audit` and secret scan.
- **AC:** green on `main`; a failing test fails the PR.
- **Tests:** verify once with a deliberately failing test on a branch.

### E1 — Catalogue and ingestion

**T1.1 NormalisedJob and adapter contract** · P0 · S · depends: T0.1

- Zod schema for `NormalisedJob`; adapter interface `fetchBoard(board) → { complete: boolean, jobs: NormalisedJob[] }` that follows provider pagination and reports `complete: false` for truncated, malformed or partial feeds (ADR-001); shared HTTP helper with timeout (10 s), 2 retries with jitter honouring `Retry-After`, response size cap; apply-URL validation.
- **AC:** unknown values stay null/`unspecified`, never guessed; apply URL must be `https:` on an allow-listed host; HTML converted to plain text.
- **Tests:** unit tests for URL validation (`javascript:`, `http:`, private IPs, unknown hosts), HTML-to-text (scripts removed), retry and timeout behaviour with a mocked fetch.

**T1.2 Greenhouse adapter** · P0 · M · depends: T1.1

- Verify the public board endpoint and terms first. Map title, location, description, apply URL, posted date, salary only where published, work mode only from explicit fields or unambiguous text.
- **AC:** recorded fixtures map correctly; empty board → `[]`; missing fields → unknown; duplicates in one response collapse.
- **Tests:** contract tests on recorded fixtures (normal, empty, missing fields, HTML with script, duplicates); mocked 429, timeout, 500.

**T1.3 Lever adapter** · P1 · M · depends: T1.1 — same AC and tests as T1.2.

**T1.4 Ashby adapter** · P1 · M · depends: T1.1 — same AC and tests as T1.2, including published compensation.

**T1.5 Catalogue seed** · P0 · S · depends: T0.2

- Seed file of companies and boards (start with 10 verified, grow to 30+ UK-hiring employers); validation script that checks each board responds before enabling it.
- **AC:** seed is idempotent; boards come only from the seed.
- **Tests:** integration test seeds twice, no duplicates.

**T1.6 Board refresh** · P0 · M · depends: T1.2, T0.2, T2.1

- Claim stale boards (`last_successful_fetch_at` older than 24 h, lease free) with `UPDATE … RETURNING`, setting a fresh `fetch_lease_token`; fetch without holding a transaction; commit only if the token still matches; in one transaction per board if the snapshot is complete, upsert jobs (classifying location with T2.1 and seniority from the title, computing `content_hash` and setting `content_changed_at` when it is new or differs, D43), set `last_seen_at`, set `closed_at` on jobs missing from a successful fetch, clear `closed_at` (and set `content_changed_at`) on closed jobs that reappear, record status, reset `consecutive_failures` on success or increase it on failure (disable the board after 5, `12` §4), clear lease. A failed fetch records the error, keeps jobs, clears the lease.
- **AC:** fresh boards are never fetched; two concurrent refreshes fetch a stale board once; re-fetching creates no duplicates; removed jobs closed, not deleted; reappearing jobs reopened; an incomplete snapshot closes nothing; a commit with a stale lease token is rejected; `content_hash` is stable for unchanged content and `content_changed_at` moves only when the hash changes or the job reopens; expired leases are reclaimable.
- **Tests:** integration tests with fake adapters and a fixed clock for each AC, including concurrency.

### E2 — Search core

**T2.1 Criteria schema and UK location classification** · P0 · M · depends: T0.1

- Shared Zod criteria schema (`05` §3 rules) used by form and API. UK place dictionary and `classifyLocation(text) → { scope, places }` per D05; `in-office` ↔ `in_office` mapping.
- **AC:** salary without period/currency rejected; unknown fields rejected; caps enforced; classification matches the D05 examples.
- **Tests:** table-driven unit tests: "London", "London, UK", "Remote - UK", "Remote (EMEA)", "Remote - US", "Berlin, Germany", "Hybrid – Manchester or London", "Edinburgh", "Belfast", "", "Anywhere".

**T2.2 Hard filters** · P0 · S · depends: T2.1, T1.1

- Exclude only `non_uk` jobs and explicit work-mode conflicts (e.g. user wants remote only, job is explicitly in-office).
- **AC:** unknown location, work mode or salary never excludes.
- **Tests:** table-driven unit tests.

**T2.3 Rules scorer** · P0 · M · depends: T2.2

- Score 0–100 from role/title match, location (D05), work mode, years of experience vs title seniority (D26), salary when currency and period match (D29), skills; penalties for missing data; fit summary, up to three reasons, missing-information list; deterministic tie-break (first seen desc, then ID).
- **AC:** same input → same output; clamped; reasons only cite known facts; weights are named constants.
- **Tests:** unit tests on a small labelled fixture set; ordering and tie-break tests.

**T2.4 Search service and `POST /api/search`** · P0 · L · depends: T2.3 (seeded data first), then T1.6

- Service: refresh stale boards within the 12 s deadline, query open jobs from active boards, filter, score, return top N with `meta`. Route: 8 KB body cap, validation, error mapping, `requestId`, `no-store`.
- **AC:** contract matches `05` §3 for 200, 413, 422, 502, 503; partial coverage when a stale board fails or misses the deadline; with all boards fresh no provider is called; no internal errors leak.
- **Tests:** service integration tests with fake adapters and fixed clock; route tests for each status; response validated against the shared response schema.

### E3 — Frontend

**T3.1 Layout shell and tokens** · P0 · M · depends: T0.1

- Provisional tokens in `globals.css` (D28); header (logo, Search, Saved), footer (Privacy), skip link, focus styles, reduced motion; real metadata.
- **AC:** contrast ≥ 4.5:1 for text; visible focus; one `h1` per page; no horizontal scroll at 320 px.
- **Tests:** component tests; Playwright axe on `/`.

**T3.2 Search form `/search`** · P0 · M · depends: T3.1, T2.1

- Fields per `03` §3; salary period and currency appear when a salary is entered; submit navigates to `/jobs?…`; "Edit search" pre-fills from the URL.
- **AC:** specific, announced errors; keyboard-only completion; values kept after errors; same schema as the server.
- **Tests:** component validation tests; Playwright keyboard-only submission.

**T3.3 Results `/jobs`** · P0 · L · depends: T3.2, T2.4

- Calls the read-only search Server Action with criteria from the URL; cards per `03` §4; toolbar with check times and edit link.
- **AC:** each state has distinct copy (design 04 §02); no percentages; real timestamps; back from a job restores scroll.
- **Tests:** component tests per state with a mocked API; Playwright happy path against the seeded DB and fake adapters.

**T3.4 Job detail `/jobs/[jobId]`** · P1 · M · depends: T2.4

- Server component; plain-text description; source, posted, first seen, last checked; closed label; apply link with `target="_blank"`, `rel="noopener noreferrer"` and disclosure.
- **AC:** unknown or malformed ID → 404; closed job labelled with a link back; no invented sections.
- **Tests:** loader integration test; Playwright open from results.

**T3.5 Saved jobs** · P1 · M · depends: T3.3

- Versioned store `buzzscout:saved-jobs:v1`; `SaveToggle` with `aria-pressed`, live announcement, undo; `/saved` with remove.
- **AC:** survives reload; corrupt or old data discarded; storage errors (private mode) handled; nothing sensitive stored.
- **Tests:** store unit tests; Playwright save → reload → remove.

**T3.6 Landing `/` and Privacy `/privacy`** · P1 · M · depends: T3.1

- Landing copy from design 04 §02, labelled non-clickable examples, one CTA to `/search`. Privacy page from `11_Privacy_Notice_V1.md`.
- **AC:** CTA works by keyboard and touch; privacy linked from footer and search form; owner placeholders filled before beta.
- **Tests:** Playwright and axe on both pages.

### E4 — Protection

**T4.1 Rate limiting** · P0 · M · depends: T0.3

- Upstash Ratelimit (D58) behind `lib/rate-limit`, keyed by HMAC-SHA-256(IP); limits from D11; IP from the right-most Google-appended `X-Forwarded-For` hop (configurable trusted hops). Only the hash is sent; counters expire with their window, so there is no cleanup job.
- The `/jobs` Proxy applies fixed minute and UTC day windows to valid guest searches before rendering results. The first check of each window starts that counter's TTL. `Retry-After` is the time until the latest exceeded window resets, rounded up to a whole second. Verify `RATE_LIMIT_TRUSTED_HOPS` against the deployed ingress as part of the Cloud Run release check.
- **AC:** 21st search in a minute → 429 with `Retry-After`; 201st in a day → 429; spoofed header prefixes can't bypass or frame another client; raw IPs never stored, logged or sent to the service; when Upstash is slow (over the 1 s timeout) or unreachable, the search is allowed (fail open, D58) and the failure is logged.
- **Tests:** service mocked at its HTTP/SDK boundary: window edges, spoofing and service unreachable.

**T4.2 Input, output and header guards** · P0 · S · depends: T2.4

- Body and field caps; text-only rendering of provider content; security headers (CSP, `frame-ancestors 'none'`, referrer policy, `nosniff`, HSTS).
- **AC:** oversize body → 413; script in fixtures renders inert; headers on every page.
- **Tests:** route tests; Playwright header check; XSS fixture test.

### E5 — Release

**T5.1 Structured logging** · P1 · S · depends: T2.4

- JSON logs with `requestId`, route, duration, boards checked and fetched, partial coverage, result count, error class. No IPs or criteria text.
- **AC:** one log line per search; errors logged once with cause.
- **Tests:** logger redaction unit test.

**T5.2 Hosting proof of concept** · P0 · M · depends: slice B

- Dockerfile (Next.js standalone, Node 24), Artifact Registry and Cloud Run in `europe-west1`, Neon project in `aws-eu-west-2`, Secret Manager, GitHub Actions deploy via Workload Identity Federation with no-traffic revision → smoke → traffic shift.
- **AC:** `cacheComponents` and `partialPrefetching` work on Cloud Run; client IP extraction verified; a rollback to the previous revision rehearsed; budget alerts at £10 and £15.
- **Tests:** post-deploy smoke script.
- **Verification on 14 December 2026:** Cloud Run in `europe-west1` serves the IAM-authenticated BuzzScout service against PostgreSQL 17 on Neon in `aws-eu-west-2`. The hosted smoke verified partial prefetch and a database-backed search. The trusted IP hop matched the observed client and returned 429 on the twenty-first search in a fresh minute. The candidate was promoted from 0% traffic, rolled back to the previous revision, and restored. The project has monthly GBP alerts at £10 and £15. The first GitHub-triggered release will verify federation after the workflow reaches `main`.

**T5.3 Catalogue to 30+ employers** · P1 · S · depends: T1.2–T1.5

- **AC:** every active board validated; zero-result rate checked against sample searches.
- **Verification:** run `npm run db:seed:validate`, then seed and refresh a disposable PostgreSQL database and run sample guest searches against it.
- **Results on 14 December 2026:** all 36 enabled boards passed validation and refreshed successfully. The live feeds exposed 1,010 UK-relevant postings with approved application links. All 12 sample searches returned results. Six of the searches showed at least one result in the first ten with both a matching title phrase and a confirmed UK location matching the search criterion.

**T5.4 Beta readiness** · P1 · S · depends: all P0

- QA checklist (design 04 §04–06), viewport matrix, keyboard and screen-reader smoke (Landing → Search → Results → Job detail → Save), cost check, privacy placeholders filled.
- **AC:** zero critical axe violations; all V1 release-blocking conditions met.

## 8. Testing summary

| Area                                  | Unit                                                      | Integration (Postgres) | Contract   | E2E                    |
| ------------------------------------- | --------------------------------------------------------- | ---------------------- | ---------- | ---------------------- |
| Criteria, location, filters, scorer   | ✔                                                         | —                      | —          | —                      |
| Adapters                              | ✔ helpers                                                 | —                      | ✔ fixtures | —                      |
| Board refresh, upsert, closing, lease | —                                                         | ✔ incl. concurrency    | —          | —                      |
| Search service and route              | ✔ pure parts                                              | ✔                      | —          | ✔                      |
| Rate limit                            | ✔ windows, spoofing, service unreachable (service mocked) | —                      | —          | —                      |
| UI                                    | ✔ components per state                                    | —                      | —          | ✔ keyboard, axe, saves |

Providers are mocked at the HTTP boundary; tests never reach Neon production or live ATS endpoints.

## 9. Security, accessibility and performance

- **Security:** no user URLs; fixed provider hosts and board-token pattern; apply-URL allowlist; text-only rendering; Zod on all input; rate limits (D11); secrets in Secret Manager; no secrets or IPs in logs; security headers; `no-store` on search.
- **Accessibility:** WCAG 2.2 AA target per design 04 §03.
- **Performance:** p95 < 1.5 s with fresh boards, ≤ 12 s with stale boards then partial; parallel fetches capped at 4 per provider; indexes from the data model.

## 10. Remaining open items

| ID  | Item                                                       | Needed by                                 |
| --- | ---------------------------------------------------------- | ----------------------------------------- |
| D23 | Whether `docs/` should be committed (currently gitignored) | Any time                                  |
| D28 | Brand tokens and SVG logo                                  | T3.1 (provisional tokens used until then) |

Everything else is decided in the register.

## 11. Risks

| Risk                                                       | Mitigation                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| ATS endpoints change or rate-limit                         | Contract tests, retries, 24 h cache, partial coverage, drift smoke checks                                   |
| First search after a quiet day is slow (many stale boards) | Parallel fetches, 12 s deadline with partial results; consider a nightly warm-up only if measured necessary |
| Few UK matches                                             | Curate UK-heavy employers; honest empty state; track zero-result rate                                       |
| Location parsing errors                                    | Unknowns never excluded; fixture tests from real strings                                                    |
| Rate-limit bypass                                          | Trusted-hop IP extraction verified on Cloud Run; global fetch caps                                          |
| Cloud Run incompatibility with Next.js 16.4 features       | Early proof of concept (T5.2)                                                                               |
| Unversioned specs                                          | D23                                                                                                         |

## 12. Definition of done

A task is done only when all acceptance criteria are met; tests were written first, failed for the right reason and now pass; existing tests pass; lint, format and typecheck pass; the build succeeds; security and accessibility requirements are met; migrations are committed and apply from empty; docs (`CLAUDE.md`, this plan) are updated; the diff contains only what the task needs; and anything not verified is reported.

**V1 is done** when every P0 and P1 task is done, the V1 definition of done in `06_Implementation_Roadmap.md` holds, T5.4 passes and the private beta has run.
