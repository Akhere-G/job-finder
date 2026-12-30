# Daily match quality, sector and company preferences — plan

Status: built on branch feat/daily-match-quality (29 Dec 2026), with the owner's choices: visa sponsorship and employment type as the extra fields, avoided sectors hidden in search too, daily bar at 55. Not committed; integration, Playwright and build left to CI.

## What exists today

- `executeDailyMatch` already inserts **up to** `DAILY_MATCH_LIMIT` (20) and can insert 0: `rankDailyCandidates` keeps only jobs where `assessJobV3(...).dailyMatchEligible` (no gate and verdict not `might_not_be_a_fit`, i.e. score ≥ 45).
- The weakness is _what_ reaches 45. A job with **no title match** can still pass on seniority (35) + skills (20) + pay/place/recency. Past work experience only feeds years (`yearsForRole`) and skill weights (`SKILL_SOURCE_WEIGHTS`: experience 1, extra 0.5, project 0.3); there is no "you have done this kind of job before" feature.
- `employers.sector`, `size_band` and `visa_sponsor_listed` exist (seeded) but scoring never reads them. `job_insights.company_values` and `benefits` exist (Nova Micro lines) but scoring never reads them.
- Jobs page: with match days but none today, the Today accordion shows a plain line "No new jobs today. We'll look again tomorrow morning." with no call to action. With no match days at all, `NoJobsYet` already links to `/search`.

## Goals

1. Daily match returns 0–20 jobs, and only **suitable** ones: a day with nothing good stays empty.
2. Match quality is driven mainly by **seniority, title and similar work experience**, then (less) **similar projects** and **matching skills**.
3. Profile gains optional **desired sectors** (soft boost) and **unwanted sectors** (hard filter).
4. Profile gains optional **values** and **company size** (soft only), plus two more fields (proposed below).
5. Today's section on `/jobs` shows an empty state with a **Search jobs** call to action when there are no matches.

## 1. Scoring: rules v3.2 (`lib/domain/scoring`, pure)

New weights (`rules-v3-weights.ts`, `RULES_V3_VERSION = "rules-v3.2"`, `DAILY_MATCH_HYBRID_VERSION = "hybrid-v3.2"`). Core features sum to 100; soft preferences add at most 12 on top and can never lift a job past the eligibility rules on their own.

| Feature                                               | Points                             | Notes                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Seniority (same band / below / unknown / above)       | 30 / 15 / 8 / −25                  | unchanged logic, reweighted; 2+ bands above stays a gate                                                                                                                                                                                                                             |
| Title (exact / family)                                | 25 / 15                            | `matchRole`, unchanged                                                                                                                                                                                                                                                               |
| **Similar work experience** (new, `v3-experience.ts`) | up to 20                           | past experience titles vs the job title through `matchRoleTitle`: exact 1.0, family 0.6; weighted by recency (current or ended ≤ 2 years ago 1.0, ≤ 5 years 0.6, older 0.3) and length (≥ 12 months full, less pro rata). Best experience counts. Reason "You've worked as {title}". |
| **Similar projects** (new, same file)                 | up to 5                            | share of the job's required + nice-to-have skills covered by project skills, plus a project name/description containing the job's title family. Reason "Your project {name} uses similar skills".                                                                                    |
| Skills                                                | up to 15 required + 5 nice to have | unchanged coverage with source weights                                                                                                                                                                                                                                               |
| Pay / place / recency                                 | as now, scaled down (8 / 8 / 4)    | gates unchanged                                                                                                                                                                                                                                                                      |
| Desired sector                                        | +5                                 | employer `sector` in `desiredSectors`                                                                                                                                                                                                                                                |
| Values                                                | up to +4                           | see §3                                                                                                                                                                                                                                                                               |
| Company size                                          | +3                                 | employer `size_band` in `companySizes`; `unknown` neutral                                                                                                                                                                                                                            |

**Daily eligibility** (`dailyMatchEligible`) becomes all of:

- no gate (adds new gate `unwanted_sector`);
- title match is exact or family (a role you never asked for is never a daily match);
- score ≥ `DAILY_MATCH_MIN_SCORE` (proposed 55, tuned with `npm run evaluate:fit`);
- verdict not `might_not_be_a_fit`.

Up to 20 eligible jobs are stored; 0 when none pass. `executeDailyMatch` needs no change for the 0 case (it already completes the run with no rows, and digests already return `empty`); an integration test will pin it.

Shared effect: `assessJobV3` also drives `/search` (signed-in) and job detail, so their verdicts and reasons change too. `explainFitV3` gains rows "Experience" and "Company" (sector, size, values) so detail and ranking agree.

Evaluation: extend `buildFitEvaluationSet` with experience titles and employer sector/size, add metrics "share of top 10 with a past matching title" and "days with 0 matches", and keep the pinned seniority-leak test. Results go on the PR.

## 2. Profile fields (database, API, form)

Migration on `profiles` (all optional, defaults empty):

| Column                            | Type                                            | Rule                                                             |
| --------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| `desired_sectors`                 | `employer_sector[]`                             | ≤ 5                                                              |
| `unwanted_sectors`                | `employer_sector[]`                             | ≤ 5; CHECK no overlap with desired (`NOT (desired && unwanted)`) |
| `company_values`                  | `text[]` from a fixed `COMPANY_VALUE_KEYS` list | ≤ 5                                                              |
| `company_sizes`                   | `company_size_band[]` (known bands only)        | ≤ 4                                                              |
| proposed `needs_visa_sponsorship` | boolean, default false                          | see §4                                                           |
| proposed `employment_types`       | `employment_type[]` (`permanent`, `contract`)   | see §4                                                           |

Touch points (the same path `willingToRelocate` took): `db/profile-schema.ts`, `profileDetailsSchema` (strict, overlap refine on `unwantedSectors`), `profile-details.ts` (`sameProfileDetails` so a change raises `version` and re-runs today's match), `read-profile-details.ts`, `save-profile.ts`, `scoring-profile.ts` + `read-match-profile.ts` → `ScoringProfile`, `components/profile/profile-requests.ts`, `profile-form-values.ts`, `profile-field-errors.ts`. No new table, so no `RUNTIME_TABLE_GRANTS` change.

Candidate query: `find-daily-candidates.ts` and the search snapshot join `employers` for `sector`, `size_band`, `visa_sponsor_listed`, and read `job_insights.company_values` and `benefits`. Unwanted sectors are also excluded in SQL for the daily query (cheap); an employer with no sector is never excluded.

`/search`: jobs in an unwanted sector are dropped before paging and counted as `meta.avoidedSectorCount`, shown like `tooFarCount` ("N jobs in sectors you avoid are hidden · Edit profile").

## 3. Values matching (`lib/domain/company-value-match.ts`, pure)

`COMPANY_VALUE_KEYS` (about 10, labels in UI): learning and development, work–life balance, flexible hours, diversity and inclusion, social impact, sustainability, transparency, autonomy and ownership, collaboration, innovation. Each key has a phrase list matched with `containsPhrase` against the job's `company_values` and `benefits` lines. Points = 4 × (matched values / chosen values), max one reason "Shares your values: {labels}". Jobs without model sections score 0 here (neutral, never a penalty).

## 4. The two extra fields (proposed — owner to confirm)

1. **Needs visa sponsorship** (checkbox). Data already exists (`visa_sponsor_listed` from the Home Office register). Soft: +4 and a sage badge "Licensed sponsor" when listed; watch-out "Sponsorship not confirmed" when unset. Not a hard filter, because unset means "not checked", not "no".
2. **Employment type** (permanent / contract, multi-select). The `employment_type` enum exists but jobs don't carry it yet: add `jobs.employment_type` set at upsert by a pure `classifyEmploymentType(title, description, salaryPeriod)` (contract, FTC, day rate, IR35, "inside/outside IR35" → contract; else permanent when stated; else unknown) plus a backfill script. Soft: +3 on a match, red badge "Contract role" when only permanent is wanted. This one is larger (ingestion + backfill); alternative: drop it and ship sponsorship alone.

## 5. Onboarding and Profile UI

- `/profile/setup`: add a 4th step **"Preferences (optional)"** after Projects (`SETUP_STEPS`, `firstStepWithError` maps the new fields to it), with a **Skip and save** quiet button beside **Save profile**. The step holds: Sectors you'd like, Sectors to avoid, What matters to you (values), Company size, and the two extra fields.
- `/profile`: the same fields in a new `PageCardSection` "Company preferences" through `ProfileSections` (shared with setup).
- Controls: multi-select checkbox pills (the work-mode checkbox pattern), `fieldset`/`legend`, hint "Optional. Up to 5.", a sector chosen in one list is disabled in the other with a hint. 320 px and keyboard checks in Playwright; add the control to `/design-system` if it becomes a new primitive.
- CV import is unchanged (it doesn't suggest preferences).

## 6. Jobs page empty state (Today)

`components/jobs/DailyJobs.tsx` `DayBody`: when today has no visible jobs, render a `StateBlock` (mood `rest`, `headingLevel` 3, title "No matches today") with text "Nothing new suited your profile today. We'll look again tomorrow morning." and actions **Search jobs** (`Button asChild` → `/search`) and quiet **Edit profile** (→ `/profile`). Earlier days keep "No jobs left from this day." The whole-page `NoJobsYet` copy is updated to mention role and experience instead of "level, pay and distance". Unit test for the Today empty state; Playwright check that the link reaches `/search` by keyboard.

## Delivery order (one PR, small commits)

1. Pure scoring: `v3-experience.ts`, weights, eligibility, values matcher (unit tests first).
2. Migration + Profile schema/API + `ScoringProfile` + candidate joins (integration tests: overlap CHECK, unwanted sector excluded, 0-match day completes).
3. Search meta `avoidedSectorCount` and fit table rows.
4. Setup step + Profile section UI.
5. Today empty state.
6. Optional: employment type classifier + backfill (if confirmed).
7. `evaluate:fit` run, CLAUDE.md updates (Rules v3, Profile page and API, Daily match, Jobs page sections).

## Open questions

1. Confirm the two extra fields (visa sponsorship, employment type) or name others.
2. Should unwanted sectors also hide jobs in `/search` (proposed yes, with a hidden count), or only in daily matches?
3. Daily quality bar: start at 55 and require a title match — OK?
4. Is the values list above right?
