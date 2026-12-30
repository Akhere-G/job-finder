# 15 — Matching v2 Technical Specification (V3.5)

**Status:** Draft for owner review · **Date:** 24 December 2026 · **Register:** D14, D17, D53 (decided); D61 (proposed, §12) · **Tickets:** T22.18 [#266](https://github.com/Akhere-G/job-finder/issues/266), T22.19 [#267](https://github.com/Akhere-G/job-finder/issues/267), T22.20 [#268](https://github.com/Akhere-G/job-finder/issues/268), T22.21 [#269](https://github.com/Akhere-G/job-finder/issues/269) · **Delivery plan:** [matching v2 plan](../plans/2026-12-24-matching-v2-t22.18-t22.21.md)

## 1. Purpose and scope

The December 2026 review found three ranking problems: close title synonyms are missed ("Software Engineer" never finds "Backend Developer"), internships and staff roles are mixed together for the same person, and nearly every card shows the same three reasons. This specification fixes them without an LLM, measures the fix, and keeps hybrid ranking on for saved searches.

**In scope:** role families and title synonyms; a versioned `rules-v2` scorer used by guest search, rules runs and hybrid runs; a labelled evaluation set of 30 searches with a three-way comparison; a rules-only switch for the matching Lambdas; the embedding cost check at the grown catalogue size.

**Out of scope:** LLM reranking (D53, ADR-009), an ANN index, learning weights from user behaviour, hybrid ranking for guest search, and any change to how results are displayed (the redesign tickets own that).

**Invariant:** ranking stays explainable. Every point a job earns comes from a named feature with a named weight, reasons are plain language with no percentages or scores (D17), and a run records which scorer produced it.

## 2. Preconditions

| Dependency                          | Why                                                                                            | State                           |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------- |
| `origin/main` at `0c45a37` or later | Saved-search runs execute in the matching Lambda through the search-run queue                  | Merged (#247, #248)             |
| T22.13 per-role years (#261)        | Seniority fit uses the years of the role a job matched: `roles: { title, yearsExperience? }[]` | Open; blocks T22.19 only        |
| T22.10 tech-only ingestion (#258)   | Keeps non-tech titles out of labels and embeddings                                             | Open; recommended before T22.20 |
| T22.12 catalogue growth (#260)      | The cost check is done at that size                                                            | Open; §9 estimates both sizes   |

## 3. Current state

- **Rules v1** (`lib/search/job-ranker.ts`, version `rules-v1`): role 30 when the role phrase is in the title, location 20 (partial 10), work mode 10, experience 10 when the single years value falls in the title's seniority band, salary 10 when the minimum is met, skills 5 each up to 20 from the description, minus 10 per missing item, clamped to 0–100. Reasons are the first three matches in that fixed order, which is why cards repeat.
- **Hybrid v1** (`lib/matching/rank-catalogue.ts`, `rankHybridCandidates`): up to 80 nearest valid-embedding jobs plus 20 newest unembedded title matches, each scored as `0.6 × rules + 0.25 × search similarity + 0.15 × Profile similarity` (missing parts spread over the rest), version `hybrid-v1`.
- **Where runs execute:** on-demand runs go through the search-run queue to `workers/matching.ts`; daily runs go through `workers/run-scheduled-search.ts`. Both receive `createPacedEmbedder(createBedrockEmbedder())` and have `bedrock:InvokeModel`. So hybrid is already live in both Lambdas wherever query embeddings are valid. The web app never ranks a saved search itself.
- **Evaluation** (`lib/evaluation/`, `npm run eval:ranking`): precision@10, nDCG@10, recall@20 and latency for rules and hybrid on synthetic fixtures.

## 4. Architecture

```
SearchCriteria ──▶ scoreJob(criteria, job, version, now) ──▶ Rank
                     │
                     ├─ "rules-v1.1" ─▶ rankJob            (lib/search/job-ranker.ts)
                     └─ "rules-v2"   ─▶ scoreJobV2         (lib/domain/scoring/rules-v2.ts)
                                          ├─ matchRoleTitle   (lib/domain/role-families.ts)
                                          ├─ seniorityFit, skillCoverage, salaryFit,
                                          │  locationFit, recency
                                          └─ selectReasons

guest search (lib/search)    ──▶ scoreJob(…, ACTIVE_RULES_SCORING_VERSION)
rankByRules  (lib/matching)  ──▶ scoreJob(…, version)            scoring_method 'rules'
rankByHybrid (lib/matching)  ──▶ scoreJob → combineHybridScore   scoring_method 'hybrid'
```

- Everything under `lib/domain` is pure and takes weights and the clock as arguments, following `combineHybridScore`. Weights are named constants in `lib/config/parse-config.ts`.
- `scoreJob` (`lib/search/score-job.ts`) is the only place that chooses a scorer. Guest search, rules runs, hybrid runs and the evaluation all go through it.
- Text helpers `normaliseText` and `containsPhrase` move from `job-ranker.ts` to `lib/domain/text-match.ts` so `lib/domain` never imports `lib/search`.

## 5. Role families (T22.18)

### 5.1 Data (`lib/domain/role-families.ts`)

`ROLE_FAMILIES` lists 13 families. Each has an `id`, a display `label` used in reasons, and at least three `synonyms` (lower case, no seniority words).

| `id`               | `label`                  | Example synonyms (the list in code is longer)                                                                              |
| ------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `backend`          | Backend                  | backend engineer, backend developer, server-side engineer, api engineer, software engineer, software developer, programmer |
| `frontend`         | Frontend                 | frontend engineer, front-end developer, ui engineer, web developer, software engineer, software developer, programmer      |
| `full_stack`       | Full-stack               | full stack engineer, fullstack developer, software engineer, software developer, programmer                                |
| `mobile`           | Mobile                   | ios engineer, android developer, mobile engineer, react native developer                                                   |
| `data_engineering` | Data engineering         | data engineer, analytics engineer, data platform engineer, etl developer                                                   |
| `data_science`     | Data science             | data scientist, data analyst, quantitative analyst, decision scientist                                                     |
| `ml_ai`            | ML/AI                    | machine learning engineer, ml engineer, ai engineer, research scientist, applied scientist                                 |
| `platform`         | Platform, DevOps and SRE | platform engineer, devops engineer, site reliability engineer, sre, infrastructure engineer, cloud engineer                |
| `security`         | Security                 | security engineer, application security engineer, security analyst, penetration tester                                     |
| `qa`               | QA and testing           | qa engineer, test engineer, sdet, quality assurance engineer, automation tester                                            |
| `product`          | Product                  | product manager, product owner, technical product manager                                                                  |
| `design`           | Design                   | product designer, ux designer, ui designer, interaction designer, ux researcher                                            |
| `it_support`       | IT support               | it support engineer, service desk analyst, it technician, desktop support                                                  |

Generic titles (software engineer, software developer, programmer) belong to backend, frontend and full-stack, so a generic search widens to web roles but not to mobile, data or QA. Bare "developer" is not a synonym: it would put titles such as "Engineering Manager - Developer Tools" in all three families (found while implementing, 24 Dec 2026).

### 5.2 Matching

- `familiesForTitle(title)` returns every family with a synonym phrase in the normalised title (word-boundary match through `containsPhrase`).
- `matchRoleTitle(role, jobTitle)`:
  1. `exact` when the role phrase is in the title (today's rule).
  2. Otherwise `family` with the first family, in `ROLE_FAMILIES` order, that both titles belong to.
  3. Otherwise `none`. A role with no families can only match exactly.
- With several roles, the best match wins: any exact match beats any family match.
- Seniority words never affect the family; seniority still comes from `classifySeniority`.
- `titleSearchTerms(roles)` returns the roles plus their families' synonyms. The hybrid title-candidate query uses it, so unembedded jobs from the same family can still enter the candidate pool.

### 5.3 In the live scorer

T22.18 changes rules v1 in place and renames its version `rules-v1.1`: an exact title earns 30 (`ROLE_WEIGHT`), a family match earns 18 (`FAMILY_ROLE_WEIGHT`). Reasons are `Title matches {role}` and `Related {label} role to {role}`.

## 6. Scorer v2 (T22.19)

### 6.1 Input

`scoreJobV2(criteria: SearchCriteria, job: ScorableJob, weights: RulesV2Weights, now: Date): Rank`. `ScorableJob` holds only the fields scoring reads (title, seniority, location scope, places and text, work mode, salary fields, description, `postedAt`, `firstSeenAt`); `JobWithoutEmbedding` is assignable to it. `Rank` keeps its current shape (`score`, `fitSummary`, `reasons`, `missingInformation`), so the UI, the API and stored matches are unchanged.

### 6.2 Features and starting weights (`RULES_V2_WEIGHTS`)

| Feature             | Rule                                                                                                                                                                                                   | Points                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Title               | Exact role phrase in the title / family match (§5.2)                                                                                                                                                   | `exactTitle` 30 / `familyTitle` 18                                                                   |
| Seniority fit       | Uses the matched role's `yearsExperience` against the bands intern 0–1, junior 0–2, mid 2–5, senior 5–8, lead 8+. In band / one band away / two or more bands below the user / two or more bands above | `seniorityFit` 15 / `seniorityNear` 6 / −`seniorityFarBelowPenalty` 40 / −`seniorityAbovePenalty` 12 |
| Skills              | Each requested skill counted once, at its best place: title / requirements section / rest of description; total capped                                                                                 | `skillInTitle` 8 / `skillInRequirements` 6 / `skillInDescription` 3; cap `maxSkills` 24              |
| Salary              | Same currency and period only. Listed minimum meets the user's minimum / only the listed maximum does                                                                                                  | `salaryMeets` 10 / `salaryNear` 4                                                                    |
| Work mode           | Job's work mode equals the requested one                                                                                                                                                               | `workMode` 8                                                                                         |
| Location            | Existing location rules (`location-fit.ts`, moved from v1): full / partial                                                                                                                             | `location` 15 / `partialLocation` 8                                                                  |
| Recency             | Age from `postedAt ?? firstSeenAt`, a future date counts as today: up to 7 days / up to 30 days / older                                                                                                | `recentWeek` 6 / `recentMonth` 3 / 0                                                                 |
| Missing information | Each item in `missingInformation`                                                                                                                                                                      | −`missingInformationPenalty` 6                                                                       |

The score is the sum, clamped to `MIN_SCORE`–`MAX_SCORE` (0–100). These are starting values. T22.20 may tune them; every change is a new version string (`rules-v2.1`, …) so stored runs stay interpretable.

**Seniority rules in detail**

- No seniority contribution when the job's seniority is `unknown`, no role matched, or the matched role has no years. Years from another role are never used.
- "Bands away" counts positions in the order intern, junior, mid, senior, lead, from the user's band (the band containing their years; for an overlap, such as 2 years, the higher band) to the job's band.
- The far-below penalty is set so that, for a user with 5 or more years in a role, an internship that matches every other feature still scores below a mid-level role that matches only the title. This is the T22.19 acceptance test. If tuning breaks it, raise the penalty; never special-case interns.

**Requirements section.** `splitRequirements(description)` returns the text between the first heading line matching `requirements|qualifications|what you('|’)ll (need|bring)|about you|you have|must have` and the next heading matching `benefits|what we offer|perks|about us`. With no such heading, `requirements` is empty and every mention counts as the rest of the description. Provider descriptions are already plain text (`htmlToPlainText`), with one heading per line.

### 6.3 Reasons, gaps and fit summary

- Each feature returns a `Contribution { feature, points, reason?, gap?, confirms? }`.
- `selectReasons(contributions, 3)` takes positive contributions that have a reason, highest points first (ties in the table's order), one per feature. Cards differ because the points differ: a job that matches on skills and salary leads with those, a remote job with a weak title leads with location.
- Reasons are specific: `Title matches Backend Engineer`, `Related Backend role to Software Engineer`, `Asks for TypeScript and PostgreSQL`, `Description mentions Kafka`, `Listed salary meets your minimum`, `Top of the listed range meets your minimum`, `Listed location includes Manchester`, `Posted in the last week` (`Found in the last week` when only `firstSeenAt` is known), `Matches your preferred work mode`. Seniority in band: `Seniority suits your {years} years as {role}`.
- **Gaps** (decided): a gap that matters is placed first in `missingInformation`, not among the reasons, so "why it fits" stays positive. The only gap in v2 is seniority above the user: `Asks for more experience than your {years} years as {role}`.
- `fitSummary` is built as in v1 from the `confirms` words of the top contributions (`Matches your role, skills and salary`).

### 6.4 Version selection

- `type RulesScoringVersion = "rules-v1.1" | "rules-v2"`.
- `ACTIVE_RULES_SCORING_VERSION` in `parse-config.ts` starts as `"rules-v1.1"`. T22.20's result is the only thing that changes it.
- `hybridScoringVersion(rules)` maps `rules-v1.1` → `hybrid-v1` and `rules-v2` → `hybrid-v2`; it replaces the fixed `HYBRID_SCORING_VERSION`.
- `search_runs.scoring_version` records the version actually used. Guest search has no run row, so it records nothing. No schema change is needed.
- Every caller passes its clock: `deps.now()` in runs, `new Date()` in the guest search service, a fixed `NOW` in tests.

## 7. Evaluation (T22.20)

### 7.1 Labelled set

- **30 searches** spread over all 13 families, the five seniority levels, London / another UK city / remote, and with and without skills and a salary floor. Each search's `description` says what it covers.
- **Pooling:** `npm run eval:pool` writes, for each search, the union of the top 20 from rules v1.1, rules v2 and hybrid. Each pooled job is labelled 2 (strong), 1 (acceptable) or 0 (not relevant). Jobs outside the pool count as 0. The owner reviews every label before it is committed.
- Files: `__tests__/fixtures/ranking-evaluation/labelled-searches-2026-12.json` (existing `labelledSearchSetSchema`).

### 7.2 Frozen catalogue

- Labels are only meaningful against the catalogue they were made on, and jobs close daily. So the set ships with a snapshot: `__tests__/fixtures/ranking-evaluation/catalogue-2026-12.json.gz`. It holds open, non-`non_uk` jobs on active boards, their boards and employers, validated by `catalogueSnapshotSchema` (strict). Shared catalogue records hold no personal data.
- `npm run eval:load` loads it into a database whose name ends in `_eval` or `_test` (anything else is refused before connecting), migrates, and embeds every job through `embedPendingJobs` with the paced embedder (about one minute per 50 jobs).
- The report lists `missingLabelledJobs` per search, so a run against a different catalogue is visible rather than silently worse.

### 7.3 Metrics and the ship rule

- The report has `rulesV1`, `rulesV2` and `hybrid` (hybrid combined with rules v2), each with precision@10, nDCG@10, recall@20, and p50 and p95 latency, plus the query-embedding cost.
- `compareMethods(candidate, baseline)` is true only when nDCG@10 is strictly higher **and** precision@10 is not lower.
- **Rules v2 ships** (`ACTIVE_RULES_SCORING_VERSION = "rules-v2"`) only when `rulesV2BeatsV1`. Otherwise v1.1 stays and v2 is retuned under a new version.
- `hybridBeatsRules` compares hybrid with the active rules version. It informs, but does not change, the T22.21 default (§8).
- Results are recorded in #268 after the owner approves the comment.

## 8. Hybrid for saved searches (T22.21)

### 8.1 Switch

| Setting                   | Values            | Default                                                           | Where                                                                                                                                |
| ------------------------- | ----------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `MATCHING_SCORING_METHOD` | `hybrid`, `rules` | `hybrid` (owner, 24 Dec 2026: no users until the app is finished) | Environment of the `matching` and `run-scheduled-search` Lambdas only, from Terraform variable `matching_scoring_method` (validated) |

- The worker runtime reads and validates it once. An unknown value stops the Lambda at load, like `lib/config`.
- `WorkerRuntime.matchingEmbedder` is the paced embedder for `hybrid` and `undefined` for `rules`. The matching handlers pass it as `embedder` to `executeSearchRun`.
- `embed-jobs` keeps its own `embedder`, so job embeddings stay current under either value and switching back to hybrid needs no backfill.

### 8.2 Behaviour per run

| Condition                                                                 | Ranking                                                     | `scoring_method` / `scoring_version`  |
| ------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------- |
| Switch `hybrid`, search embedding valid after `ensureQueryEmbeddings`     | `rankByHybrid` with the active rules version                | `hybrid` / `hybrid-v1` or `hybrid-v2` |
| Switch `hybrid`, Bedrock fails (throttled, timeout, unavailable, invalid) | `rankByRules`; `embedding_failed` logged with the code only | `rules` / active rules version        |
| Switch `hybrid`, search embedding still missing or stale                  | `rankByRules`                                               | `rules` / active rules version        |
| Switch `rules`                                                            | `rankByRules`; Bedrock is not called for the run            | `rules` / active rules version        |

Guest search stays rules-only (D53).

## 9. Cost and quota

Prices from D09: Titan V2 $0.00002 per 1,000 input tokens. Account quota 60 requests a minute, one text per request, paced to 50 a minute per container; daily job limit 2,000. Pounds at $1 = £0.79.

Measured on production, 24 Dec 2026 (read-only counts): 37 boards, 3,506 open jobs, 1,952 open jobs that are not `non_uk` (the embedding queue), all embedded. Job texts average 6,190 characters, about 1,550 tokens (the earlier estimate was 1,000). The catalogue was first filled on 22 Dec, so churn is short-run: 45 new jobs on 23 Dec (22 in the queue), 5 on 24 Dec, none changed. The table keeps 5% new or changed a day as the planning figure; observed churn is lower.

|                                         | Today (1,952 jobs in the queue, 37 boards)                                         | 150 boards (≈7,900 jobs, same jobs per board)     |
| --------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------- |
| Backfill, once                          | ≈$0.06 (done; $0.09 including 876 jobs embedded before they were classed `non_uk`) | ≈$0.24; 2,000 jobs a day for 4 days, ≈40 min each |
| Daily new or changed jobs (5%)          | ≈100 jobs, ≈2 min                                                                  | ≈395 jobs, ≈8 min                                 |
| Queries (changed profiles and searches) | 1 profile, 1 saved search, 3 runs in 7 days                                        | Under 100 a day                                   |
| Monthly embedding cost                  | ≈$0.09 (≈£0.07)                                                                    | ≈$0.37 (≈£0.29)                                   |

The cost is far inside the £10–£20 budget. The limit that matters is the quota:

- A 40-minute backfill day is longer than the 2,700 s embed stage budget. That budget is not enforced (Map states cannot time out), and the 4 h execution limit holds. The embed stage runs one batch at a time and finishes before scheduled searches start.
- Pacing is per container, so runs do not share the 60 a minute. `RunScheduledSearches` runs up to 10 at once and the matching queue up to 5. Each run sends at most two requests, and only for a changed profile or search, so normal days stay far below the quota. The risk is a day when many searches need embedding together (a model or embedding-text change, or many new users): runs that are throttled after retries rank by rules that day, log `embedding_failed` with `throttled`, and embed on their next run. Pinned by `search-run-bedrock.test.ts`. If that day becomes likely, lower `RunScheduledSearches` concurrency or embed searches in the embed stage first.

## 10. Testing

| Ticket | Unit (Vitest, fixed `NOW`)                                                                                                                                                                                         | Integration (Postgres 17 + pgvector)                                                                                                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T22.18 | Every family maps real catalogue titles; generic → backend; exact beats family; seniority words ignored; multi-family titles; unknown titles exact-only                                                            | Hybrid title candidates include a same-family unembedded job                                                                                                                                                                                |
| T22.19 | Each feature; requirements split; reason selection order and one-per-feature; the internship acceptance test at 5, 8 and 12 years; varied reasons; years never borrowed from another role; foreign-currency salary | Runs record `rules-v2` and `hybrid-v2`; regression from the review's search (Software Engineer, UK, TypeScript, 5 years): the intern is not in the top half and the top three cards' reasons differ                                         |
| T22.20 | `compareMethods`; metric edge cases (all-zero labels, fewer than K results); snapshot schema                                                                                                                       | Loader into `_test`, refusal of other names; three-method report and `missingLabelledJobs` on synthetic fixtures                                                                                                                            |
| T22.21 | Runtime switch parsing; handlers pass `matchingEmbedder`; Terraform tests for the variable and its scope                                                                                                           | `executeSearchRun` with the real Bedrock embedder over a fake HTTP handler (`fake-bedrock-http.ts`): hybrid when valid; rules plus `embedding_failed` on throttling; no request under `rules`; stale search embedding refreshed then hybrid |

## 11. Rollout

1. T22.18 merges: live ranking becomes `rules-v1.1` for guest search and runs.
2. T22.19 merges with `ACTIVE_RULES_SCORING_VERSION = "rules-v1.1"`, so nothing changes yet.
3. T22.20: snapshot, labels, report; flip to `rules-v2` in the same PR if it wins.
4. T22.21 merges with the switch on `hybrid`. Check in staging that one on-demand run and one scheduled run record `hybrid` with valid embeddings, then apply to production.
5. **Fallback:** set `matching_scoring_method = "rules"` and apply, or revert `ACTIVE_RULES_SCORING_VERSION`. Neither needs a migration, and stored runs keep the version they were ranked with.

## 12. Decisions

| #              | Decision                                                                                                                                                             | State                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1              | Family matching ships into the live scorer as `rules-v1.1`, the T22.20 baseline                                                                                      | Accepted by the owner, 24 Dec 2026                   |
| 2              | Generic engineer and developer titles belong to backend, frontend and full-stack                                                                                     | Accepted                                             |
| 3              | The seniority gap goes into missing information, not reasons                                                                                                         | Accepted                                             |
| 4              | Rules v2 lands switched off and is switched on only by T22.20's result                                                                                               | Accepted                                             |
| 5              | The evaluation uses a frozen, committed catalogue snapshot                                                                                                           | Accepted                                             |
| 6              | The matching switch defaults to `hybrid`; `rules` is the fallback                                                                                                    | Accepted (owner: no users until the app is finished) |
| D61 (proposed) | Ranking changes ship only when the labelled evaluation shows a strictly higher nDCG@10 without lower precision@10, and every scorer change gets a new version string | For the register                                     |

## 13. Documentation changes

- CLAUDE.md: Reusable code (`role-families.ts`, `text-match.ts`, `lib/domain/scoring/`, `scoreJob`); Environment configuration (`RULES_V2_WEIGHTS`, `ACTIVE_RULES_SCORING_VERSION`); Commands (`eval:pool`, `eval:load`, the rerun steps); Embeddings and Hybrid ranking (remove "never wired in the app yet", describe `MATCHING_SCORING_METHOD`).
- Decision register: D61; the D09 cost line from §9.
- Roadmap: tick the labelled UK evaluation set (rules vs hybrid) under V3.
