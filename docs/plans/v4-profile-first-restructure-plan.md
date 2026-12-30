# BuzzScout restructure: profile first, daily matches (T23)

Status: **approved by the owner**, 25 Dec 2026 (D63–D67 as written; 20 daily matches, guests keep Search, 20 results per Search page; Nova Micro insights on with the daily cap; the production reset is pre-approved). Mockups: [docs/design/profile-first-mockups/index.html](../design/profile-first-mockups/index.html). GitHub: [project 7](https://github.com/users/Akhere-G/projects/7), milestone "T23 — profile-first restructure", issues #302–#319 (§10).

## 1. The person we build for

An unemployed or at-risk UK tech professional. They are tired, short on time and money, and have been shown too many jobs that are not for them. What they want:

1. **Tell us once.** Upload a CV or fill a short form, then stop thinking about search settings.
2. **Get a short list every day** of open roles that suit their level, pay and location, without repeats.
3. **Know in five seconds why a role suits them and why it might not**: level, pay, distance, skills they have and skills they lack.
4. **Never be shown roles far above their level** or far below their pay without a clear warning. This is the biggest source of frustration and wasted applications.
5. **Track what they applied to** without a spreadsheet.

Everything below is judged against one question: does it help this person decide faster and more correctly whether to apply, at a running cost inside £10–£20 a month?

## 2. What changes and why

| Today                                                                                   | Problem for the job seeker                                                               | After                                                                                                                                                       |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6 member pages: Signals, New search, Saved searches, Saved, Applications, Notifications | Too many places to look; saved searches make them manage queries instead of getting jobs | **3 pages:** Jobs, Search, Applications. Profile and Notifications live under the avatar                                                                    |
| Several saved searches, each with criteria versions and run history                     | Nobody wants to manage search history; runs and versions are our concept, not theirs     | **One Profile drives one daily match** per person. No saved searches, no run history in the UI                                                              |
| Profile is a summary, a skills list and one years number                                | Years are guessed; no idea what they actually did                                        | **Experience timeline** (title, description, start, end, skills per role), up to 5 target roles, minimum pay, home town and commute distance, work modes    |
| Seniority is one feature among many                                                     | Senior and lead roles leak into a mid-level person's list                                | **Seniority is a gate plus the heaviest weight**: two levels above is never a daily match; one level above is shown only with a clear badge                 |
| Fit shown as reasons and missing information                                            | Hard to scan                                                                             | **Verdict + badges**: "Strong match", "Worth a look", "Might not be a fit", plus "Above your current level", "Below your pay", "Far away", "Missing skills" |
| Jobs store only title, location, salary and description                                 | We can't say "you have 4 of 5 required skills"                                           | **Job insights** stored per job: required skills, nice-to-have skills, key requirements, minimum years asked                                                |
| Location is a region key                                                                | "London" vs someone in Reading is invisible                                              | **Home town + distance** from a static UK gazetteer; "≈ 38 miles away" on every non-remote job                                                              |

## 3. Information architecture

### Members

| Nav              | Route           | Purpose                                                                                                                                                                  |
| ---------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Jobs** (home)  | `/jobs`         | Today's new matches, then earlier days, grouped by date. Only new jobs each day, never repeats. Save, dismiss ("Not for me"), open                                       |
| **Search**       | `/search`       | One page: criteria at the top, prefilled from the Profile, paginated results below. Sort toggles: **Best fit · Newest · Highest pay · Closest**. Nothing is saved        |
| **Applications** | `/applications` | Tracker with statuses Saved, Applied, Interviewing, Withdrew, Rejected, Hired, plus "Role closed"; one row per job with a status dropdown and an actions menu (see §3.1) |
| Avatar menu      | —               | **Notifications** (dropdown list, unread dot), **Profile** (`/profile`), **Settings** (`/settings`: email digest, delete account), Privacy, Sign out                     |
| Job detail       | `/jobs/[jobId]` | Verdict, badges, why it suits, why it might not, skills you have/lack, requirements, apply link                                                                          |

### Guests

Landing `/`, **Search** (`/search`, same page without a Profile, criteria entered by hand), job detail, sign up / sign in, employers, privacy. Guest browser-local saves are **removed** (decision D66 below): saving prompts sign-up, which is where the value is.

### Removed routes

`/signals`, `/searches`, `/searches/new`, `/searches/[id]`, `/searches/[id]/runs/[runId]`, `/saved` (becomes the "Saved" filter on Applications), `/notifications` (becomes the dropdown), `/onboarding/*` (becomes first-run Profile setup at `/profile/setup`). Old URLs redirect: `/signals` and `/searches*` → `/jobs`, `/saved` → `/applications?status=saved`.

### 3.1 Layout and check-in (owner direction, 25 Dec 2026)

- **One card per page.** Each page has its title above one large card; subsections inside it are separated by spacing and headings, and list rows by a divider. No small cards per section and no side rail. Applies to Jobs, Search, Job detail, Applications, Profile, first run and onboarding.
- **Jobs.** Title "Jobs", no subtitle. One card holding an accordion per date (title: day, date and job count; today open, earlier days closed). The rows are the shared job row.
- **Search.** Title, no subtitle, the form, the sort toggles, then one card with the shared job rows; pagination sits below the card.
- **Shared job row.** Title, verdict, facts, badges and (on Jobs and Search) the reason line; Save plus a ⋯ actions menu at the far right. Applications uses the same row with "Updated …", the status dropdown and the ⋯ menu (View job, Open on employer ↗, Add a note, Unsave or Remove).
- **Statuses.** `applications.status` becomes `saved`, `applied`, `interviewing`, `withdrew`, `rejected`, `hired` (replacing `not_applied`, `applied`, `user_withdrew`, `company_rejected` plus the separate saved review state). Migration is part of the reset in §8.
- **Check-in popup.** On app load, at most once a week, ask about up to 3 jobs: applied 14+ days ago with no change, or interviewing 10+ days with no change, oldest first. One job per card with four answers; a short reply from Scout (for example "Hot honey! That's great news.", "There are plenty more jobs in the hive.", "You've been a busy bee!") confirms the change, then the card slides out and the next one in. "Ask me later" snoozes for a week. Answers write the status through the same API as the dropdown. Reduced motion swaps cards without sliding.
- **States.** Every page has loading (skeleton rows, Scout for longer waits), empty and error states with the Scout mascot and one next action.

## 4. Profile

```
Profile
  target roles      1–5 job titles ("Frontend Engineer", "Full Stack Developer")
  minimum pay       amount, currency (GBP), period (year | day)
  home town         one place from the UK gazetteer (e.g. "Reading")
  max distance      miles (10 | 25 | 50 | 100 | any); ignored for remote jobs
  work modes        any of remote, hybrid, in-office
  experience[]      title, company (optional), description, start month, end month or "current", skills[]
  projects[]        name, description, skills[] (typed by hand or inferred from the CV)
  extra skills      skills not tied to a role or project (certifications, courses)
  summary           optional free text, used only for the embedding
```

- **Years of experience are derived**, never typed: merge the experience date ranges (overlaps count once) for total years, and compute years per target role from experience whose title matches the role or its family (`lib/domain/role-families.ts`). This replaces T22.13 per-role years.
- **Skills** = union of experience, project and extra skills, each tagged with its source. A skill used in a role in the last 3 years counts as current.
- **Projects count, but much less than work.** A skill known only from a project counts as **0.3** of a skill from experience in skills coverage, and the badge says so ("React: from a project"). Projects add **no years** and never change the seniority band, so a side project can't push a junior into senior roles. In the Profile embedding, project text is included after experience and capped at 25% of the text.
- **CV import** fills the form, never saves on its own: the person reviews every field. The existing pipeline (in-memory read, redaction, Nova Micro extraction, nothing stored) is extended to return experience and project entries instead of flat roles.
- First run: `/profile/setup` offers "Upload CV" or "Fill in by hand", then the same form. The first daily match runs immediately on save, so Jobs is never empty on day one.

## 5. Matching

### 5.1 One daily match per person

Replaces SavedSearch/SearchRun/JobMatch (ADR-004, 005, 006, 008 superseded; ADR-007 kept).

- `executeDailyMatch(deps, userId, runDate)`: lease on `match_runs (user_id, run_date)` unique; reads the Profile at its current `version`; ranks the catalogue; stores the **top 20 jobs not matched before** as `job_matches` with `matched_on = runDate`; marks the run complete. Idempotent by the unique key. A Profile edit triggers a re-run for today (replacing today's matches that are not saved or opened).
- Daily workflow (Step Functions) keeps its shape: prepare lists active users with a Profile instead of saved searches; the match Map calls `run-daily-match`. Digest is one email per person per day with that day's new matches.

### 5.2 Hard gates (never a daily match; shown in Search with the warning badge)

| Gate            | Rule                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Seniority       | Job's level is **two or more bands above** the person's band for the matched role (bands: intern, junior, mid, senior, lead; years from §4) |
| Years asked     | The job's extracted minimum years exceeds the person's years for the role by more than 2                                                    |
| Pay             | Job publishes a range and its **maximum** is below 90% of the minimum pay (same currency and period, day rates annualised at 220 days)      |
| Distance        | Job is not remote-UK-eligible and every listed place is beyond max distance (+10% tolerance)                                                |
| Location scope  | `non_uk` (unchanged)                                                                                                                        |
| Already handled | Dismissed, applied or previously matched                                                                                                    |

### 5.3 Scoring (rules v3 inside the existing `lib/domain/scoring`)

| Feature              | Max points | Notes                                                                                                                                     |
| -------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Seniority fit        | **35**     | Same band 35; one below 20; one above **−25** and "Above your current level"; unknown level 10                                            |
| Role title           | 25         | Exact 25, family 15                                                                                                                       |
| Required skills      | 20         | Weighted share of the job's required skills the person has (experience 1.0, extra skill 0.5, project only 0.3); nice-to-haves add up to 5 |
| Pay                  | 10         | Meets minimum 10; not listed 3 and "Pay not listed"; below minimum −15 and "Below your pay"                                               |
| Distance / work mode | 10         | Within distance or remote 10; work mode not wanted 0                                                                                      |
| Recency              | 5          | Posted in the last 7 days                                                                                                                 |

Hybrid ranking keeps blending this rules score with Profile similarity (embedding of experience titles, descriptions and skills); the hybrid weight stays below seniority so similarity can never lift a role over a level gap.

### 5.4 Verdict and badges (no percentages, D17)

- **Strong match**: score ≥ 70 and no warning badge.
- **Worth a look**: score ≥ 45, or one warning.
- **Might not be a fit**: score < 45 or two or more warnings (Search only; never in daily matches).

| Badge                           | Tone | Shown when                                     |
| ------------------------------- | ---- | ---------------------------------------------- |
| Your level                      | sage | Seniority band matches                         |
| Pays your minimum               | sage | Published range reaches the minimum            |
| Remote (UK) / Within N miles    | sage | Remote-eligible or within distance             |
| You have 4 of 5 required skills | sage | ≥ 60% coverage                                 |
| **Above your current level**    | red  | One band above (Search: also two or more)      |
| **Below your pay**              | red  | Published max below minimum                    |
| **Far away (≈ 85 miles)**       | red  | Beyond max distance                            |
| **Might not be a fit**          | red  | Verdict                                        |
| Pay not listed                  | grey | No published salary                            |
| Missing: Kubernetes, Go         | grey | Required skills the person lacks (max 3 named) |

Each job row shows the verdict, up to 4 badges, one line "Why it suits you" and, if any, one line "Watch out". Job detail shows the full table (the `FitTable` pattern from T22.4 stays).

## 6. Job insights (stored per job)

New table `job_insights` (one row per job, shared catalogue data, no personal data):

| Column                                    | Meaning                                           |
| ----------------------------------------- | ------------------------------------------------- |
| `job_id` PK → jobs                        |                                                   |
| `required_skills text[]`                  | Normalised skill names (≤ 15)                     |
| `nice_to_have_skills text[]`              | (≤ 15)                                            |
| `requirements text[]`                     | Short plain-text bullets (≤ 8, ≤ 160 chars each)  |
| `min_years_required smallint`             | Smallest years figure the advert asks for, if any |
| `seniority_hint`                          | Level stated in the body when the title has none  |
| `input_hash`, `extractor`, `extracted_at` | Re-extract only when the description changes      |

**Cheapest effective approach, two stages:**

1. **Deterministic first** (free): split the description on headings ("Requirements", "What you'll bring", "Nice to have", "Bonus"…) and match a curated skills dictionary (`lib/domain/skills-dictionary.ts`, ~400 terms with aliases: "JS" → JavaScript, "k8s" → Kubernetes). Regex for "N+ years".
2. **Nova Micro** (already approved for CV extraction, ADR-011) only for new or changed UK tech jobs, with the same forced-tool, strict-schema, untrusted-text rules as CV extraction; its output is cut back to dictionary skills. Estimate at 150 boards: ~395 new or changed jobs a day × ~1,550 input tokens ≈ **$1–2 a month**, backfill of ~7,900 jobs ≈ **$0.60 once** (verify against current Bedrock eu-west-2 pricing before enabling). A daily cap (`JOB_INSIGHT_DAILY_LIMIT`, 1,000) and a switch (`JOB_INSIGHTS_MODEL=rules|nova-micro`) keep it bounded; the deterministic result is the fallback on any failure.

Runs as a new daily-workflow stage between ingest and embed (`extract-job-insights` Lambda, batches of 25, concurrency 1).

## 7. Distance

- `lib/domain/uk-gazetteer.json`: ~1,700 UK towns and cities with lat/lng and county, built once from the ONS Index of Place Names (Open Government Licence) by `scripts/build-gazetteer.ts`, committed, no runtime lookups, no API costs.
- `classifyLocation` already returns `places`; extend it to resolve each place to a gazetteer key (`job_location_keys text[]` on `jobs`, computed at ingest).
- `distanceMiles(home, place)` haversine, pure, in `lib/domain/distance.ts`. Distance shown rounded ("≈ 38 miles"). Remote-UK-eligible jobs show "Remote (UK)" and never "Far away".
- Home town is personal data and lives only on the Profile.

## 8. Database changes (reset allowed: no users yet)

One migration set after a full reset; staging and production are wiped and re-seeded (catalogue only).

| Action      | Tables                                                                                                                                                                                                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Drop**    | `saved_searches`, `search_runs`, `job_matches` (old), `notifications` + `notification_jobs` + `notification_deliveries` (recreated per user)                                                                                                                                          |
| **Rewrite** | `profiles` (target roles, pay, home town, distance, work modes, extra skills, summary, version, embedding)                                                                                                                                                                            |
| **New**     | `profile_experiences`, `profile_projects` (user, name, description, skills[], position), `match_runs`, `job_matches` (user, job, run, `matched_on`, score, verdict, badges jsonb, reasons jsonb, scoring version; unique user+job), `job_insights`, `notifications` per user and date |
| **Alter**   | `jobs` + `job_location_keys text[]`; `applications` unchanged                                                                                                                                                                                                                         |
| **Keep**    | auth tables, `employers`, `employer_boards`, `applications`, `user_activity_days`                                                                                                                                                                                                     |

Retention (D44) applies to `match_runs`, `job_matches` not saved or applied, and notifications after 90 days.

## 9. Review of pending work against this goal

| Item                                                        | Verdict                                                                                         | Why (job seeker's view)                                                                                                           |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| #269 T22.21 Hybrid ranking in production for saved searches | **Rework** into T23 matching                                                                    | Hybrid is worth keeping for semantic fit, but must rank daily matches, and only after the seniority gate                          |
| #268 T22.20 Evaluation of rules v1/v2/hybrid                | **Keep, retarget**                                                                              | The only way to prove the "no jobs above my level" promise. Add a seniority-leak metric: share of top 20 more than one band above |
| #261 T22.13 Per-role years in criteria                      | **Close, superseded**                                                                           | Years now come from the experience timeline; no one should type years per role                                                    |
| #264 T22.16 Fill criteria and Profile from a CV             | **Rework** into T23.4                                                                           | CV import is the fastest way to "tell us once"; output becomes experience entries                                                 |
| #262, #263 CV upload and extraction                         | **Keep (done in code)**; close after T23.4 reuses them                                          |                                                                                                                                   |
| #265 T22.17 Privacy notice for CV                           | **Keep**, update for home town and experience data                                              | Trust matters more when we hold work history                                                                                      |
| #260 T22.12 Catalogue to 150 boards                         | **Keep, high priority**                                                                         | More good jobs is the product                                                                                                     |
| #249–#259, #266–#267, #270–#274 V3.5 UI tickets             | **Close** those tied to saved searches, signals or run history; fold layout work into T23 pages | Saves building screens we are deleting                                                                                            |
| #180 SQS run requests, #185 digests from workflow           | **Rework** per user                                                                             | Digest becomes one email a day per person                                                                                         |
| #192 Rate limit signed-in routes                            | **Keep**                                                                                        | Applies to Search and Profile                                                                                                     |
| #202 Shared search definitions, #205 showing scores         | **Close**                                                                                       | Saved searches are gone; scores stay hidden (D17), badges replace them                                                            |
| #161, #162, #190 beta readiness                             | **Keep**, after T23                                                                             |                                                                                                                                   |

Merged #300 (rules-v2 scorer) is the base for rules v3; its per-feature `Contribution` design already fits badges.

## 10. Delivery plan (tickets T23.x)

Order is by dependency; each ticket ships behind passing CI.

| #             | Ticket                                                                                                                     | Depends on     |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------- |
| T23.1 (#302)  | Decisions and ADRs: D63–D67, supersede ADR-004/005/006/008, update CLAUDE.md vocabulary                                    | —              |
| T23.2 (#303)  | Schema reset: new Profile, experiences, match runs, job matches, job insights, notifications; drop saved searches and runs | T23.1          |
| T23.3 (#304)  | Profile API and `/profile` form: experience timeline, projects, target roles, pay, home town, distance, work modes         | T23.2          |
| T23.4 (#305)  | CV import fills the Profile form (experience and project entries)                                                          | T23.3          |
| T23.5 (#306)  | UK gazetteer, job location keys at ingest, `distanceMiles`                                                                 | T23.2          |
| T23.6 (#307)  | Job insights: deterministic extractor and skills dictionary                                                                | T23.2          |
| T23.7 (#308)  | Job insights: Nova Micro stage in the daily workflow, cap and switch                                                       | T23.6          |
| T23.8 (#309)  | Rules v3: seniority gate and weights, pay, distance, skills coverage, verdict and badges                                   | T23.5, T23.6   |
| T23.9 (#310)  | `executeDailyMatch`, `match_runs`, first run on Profile save, re-run on edit                                               | T23.8          |
| T23.10 (#311) | Daily workflow: per-user match stage replaces saved searches                                                               | T23.9          |
| T23.11 (#312) | Jobs page: matches grouped by date, save, "Not for me", empty and first-run states                                         | T23.9          |
| T23.12 (#313) | Search page: Profile prefill, pagination, sort toggles (best fit, newest, highest pay, closest)                            | T23.8          |
| T23.13 (#314) | Job detail: verdict, badges, skills you have/lack, requirements                                                            | T23.8          |
| T23.14 (#315) | Navigation: 3 pages, avatar menu with notifications dropdown, redirects, remove old routes and code                        | T23.11, T23.12 |
| T23.15 (#316) | Daily digest per person and in-app notifications                                                                           | T23.10         |
| T23.16 (#317) | Evaluation: seniority-leak and fit metrics over a labelled set (reworks #268)                                              | T23.8          |
| T23.17 (#318) | Privacy notice update and retention for new tables                                                                         | T23.2          |
| T23.18 (#319) | Reset staging and production, smoke test, update CLAUDE.md                                                                 | all            |

## 11. Decisions for the owner

| ID  | Proposal                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- |
| D63 | One Profile per person drives one daily match; saved searches and run history are removed                                           |
| D64 | Seniority gate: two or more bands above never appears in daily matches; one band above appears only with "Above your current level" |
| D65 | Job insights stored per job; deterministic first, Nova Micro for new or changed jobs under a daily cap                              |
| D66 | Guest browser-local saves removed; guests can search, saving needs an account                                                       |
| D67 | Distance from a committed ONS gazetteer; home town and max distance on the Profile                                                  |

Open questions: daily match size (proposed 20); whether guests keep Search at all (proposed yes, for sign-ups); Search page size (proposed 20).
