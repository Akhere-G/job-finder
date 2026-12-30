# Plan: browse employers and their open jobs

Status: draft for the owner, 26 Dec 2026. Not a ticket yet.

## Goal

A job seeker can page through the employers BuzzScout covers, sort them by what helps them choose where to work, open one employer and see its open UK tech roles.

## What exists today

- `/employers` (T22.6) lists every active employer on one page, sorted by name: name (linked to the website when `https:`), "N open UK roles", "Checked …". Data comes from `readEmployerDirectory` in `lib/search/employer-coverage.ts`, through the uncached `loadEmployerDirectory` action. Rows use `SectionRow` in a plain `ul`, not one `PageCard`.
- The catalogue has 150 employers. The `employers` table stores only `name` and `website_url`. **There is no size or industry data.**
- The data model already plans `employers.size_band` (`company_size_band`: `micro`, `small`, `medium`, `large`, `unknown`) and `employers.industry` (curated text) for V1.5. Values must come from the curated catalogue and are never inferred (doc 04 §106).
- `lib/employers/seed.ts` only inserts missing employers. It never updates an existing one, so it cannot add size or industry to the 150 rows already stored.
- Reusable pieces: `PageCard`, `RowList`, `JobRow`, `StateBlock`, `SkeletonRows`, `ResultsToggles` (pill sort buttons with `aria-pressed`), `ResultsPagination` (Previous / Page X of Y / Next), `pageResults`, and `hardJobFilter` (open, active board, not `non_uk`).

## Blocking gap

Sorting by size needs data the catalogue does not have. Someone has to record a size band, and ideally an industry, for 150 employers by hand. Until that is done, every employer is `unknown` and the size sort does nothing useful. See question 1.

## Research: what people filter companies by

Checked 26 Dec 2026.

- **Built In's company directory** filters by location, office type (hybrid, on-site, fully remote), industry (a fixed list of about 100), size (1–10, 11–50, 51–200, 201–500, 501–1000, 1000+), "has open jobs", job title, job location, "has open remote jobs", perks, diversity practices and tech stack.
- **Wellfound** shows company size, funding raised and company type on each company.
- **Welcome to the Jungle** keeps contract type, location, remote work and salary filters next to its "explore companies" pages.
- **What UK workers weigh.** Owl Labs' State of Hybrid Work 2025 (UK) puts pay first: 92% call it their top priority. Flexibility, career growth and job stability follow. The CIPD's 2025 flexible-working report finds that advertising flexibility matters for attracting staff, and that 65% of organisations now require minimum office days.
- **UK-specific need.** People who need a Skilled Worker visa can only be hired by a licensed sponsor. The Home Office publishes the register of licensed sponsors on GOV.UK.

This plan keeps only filters BuzzScout can fill honestly: from its own job data, or from a small curated field the owner can check. Perks, diversity practices and funding need data we cannot keep accurate, so they are deferred.

## What the user sees

### `/employers`: the directory

One `PageCard`, with the filters on top, then the status line, then a `RowList` of 20 employers per page. Every filter, the sort and the page live in the URL, for example `?sector=fintech&size=medium&remote=1&sort=pay&page=2`. The filters are a GET form, so they work before hydration and links can be shared. A Clear filters link sits next to them.

**Filters.** All filters combine with AND. Picking several values inside one select or checkbox group matches any of them (OR).

| Filter       | Control                                | Values                                                                                                                                                                                                                                                                                                                                          | Source                                                                                             |
| ------------ | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Sector       | `NativeSelect`                         | A fixed curated list (`EMPLOYER_SECTORS`): fintech, banking and insurance, healthtech, e-commerce and retail, marketplaces, travel and mobility, media and gaming, enterprise software, developer tools and infrastructure, cybersecurity, AI and data, climate and energy, edtech, public sector and non-profit, consultancy and agency, other | curated                                                                                            |
| Company size | `ToggleGroup` pills                    | 1–49, 50–249, 250–999, 1,000+                                                                                                                                                                                                                                                                                                                   | curated (see the bands below)                                                                      |
| Hiring for   | `TokenInput` with `suggestRoles`       | role titles                                                                                                                                                                                                                                                                                                                                     | derived: an employer matches when any open role matches the title or its family (`matchRoleTitle`) |
| Location     | `NativeSelect` of UK towns (gazetteer) | one town                                                                                                                                                                                                                                                                                                                                        | derived: any open role whose `job_location_keys` include it, or a remote-friendly role             |
| Work mode    | checkboxes                             | Has remote roles, Has hybrid roles                                                                                                                                                                                                                                                                                                              | derived from `jobs.work_mode`                                                                      |
| Shows pay    | checkbox                               | At least one role with a published salary                                                                                                                                                                                                                                                                                                       | derived                                                                                            |
| Level        | `NativeSelect`                         | Junior, Mid, Senior, Lead                                                                                                                                                                                                                                                                                                                       | derived: any open role at that `jobs.seniority`                                                    |
| Tech stack   | `TokenInput` with `suggestSkills`      | skills                                                                                                                                                                                                                                                                                                                                          | derived: any open role whose `job_insights` required or nice-to-have skills include it             |
| Visa sponsor | checkbox                               | On the UK register of licensed sponsors                                                                                                                                                                                                                                                                                                         | curated (see question 6)                                                                           |

**Size bands.** These replace the planned micro/small/medium/large bands with ones that separate tech employers better. The 150 employers are mostly 50+, so 1–9 alone would be empty. The values stored are `startup` (1–49), `scaleup` (50–249), `midsize` (250–999), `enterprise` (1,000+) and `unknown`. This changes the doc 04 enum and needs a decision (question 1).

**Sorts.** These are pill buttons, like `ResultsToggles`.

| Sort              | Order                                                                                                                                                                      | Ties |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| A–Z (default)     | name, `en-GB` collator                                                                                                                                                     | id   |
| Most open roles   | open UK roles, high to low                                                                                                                                                 | name |
| Recently hiring   | newest `first_seen_at` among open roles, employers with none last                                                                                                          | name |
| Highest pay       | highest published GBP yearly maximum among open roles, then employers with none. Comparable salaries only (D29: GBP and yearly; day rates are never converted for sorting) | name |
| Most remote roles | count of remote roles, high to low                                                                                                                                         | name |
| Company size      | largest band first, unknown last; a second press of the same pill reverses it, still with unknown last                                                                     | name |
| Best match for me | signed in with a Profile only: count of open roles `assessJobV3` marks `dailyMatchEligible`, high to low. Guests do not see this pill                                      | name |

**Status line.** "N employers" or "N of 150 employers match", announced in a `role=status` like `ResultsCount`.

**Each row** shows:

- the name, linking to `/employers/[employerId]`
- sector, then size ("50–249 people"), or "Size not provided"
- "N open UK roles"
- the work-mode split ("12 remote · 8 hybrid · 3 in office"), leaving out zero counts
- "N show pay"
- the top three skills across its roles
- a "Visa sponsor" badge when it is confirmed
- "Checked …"
- for a signed-in person with a Profile, "N roles fit you" when that count is above 0

Below the list: Previous / Page X of Y / Next. A page past the end shows the last page, as on `/search`. The page keeps today's loading, error and empty states and the coverage intro line. It adds a no-match state, "No employers match these filters", with Clear filters.

**At 320 px**, the filters collapse into a "Filters (N on)" disclosure (`Accordion`) above the list. The sort pills wrap.

Nothing on the page shows a percentage, score or invented figure (D17, design 04).

### `/employers/[employerId]`: one employer

One `PageCard`:

1. **Header.** h1 is the name. Then the website (only `https:`), size band, industry, "N open UK roles", "Checked …" and a back link to the directory that keeps its sort and page.
2. **Open roles.** A `RowList` of `JobRow`s (title → `/jobs/[jobId]`, facts: location, work mode, salary when published, posted time), sorted by Newest or Highest pay, 20 per page.
3. **States.** An unknown id, a non-UUID id or an employer with no active board gives a not-found `StateBlock`. No open roles gives "No open UK roles right now" with a Search jobs link. Loading uses `SkeletonRows`. A failed load gives an error `StateBlock` with Try again.

Signed-in people get Save on each row and, if they have a Profile, the verdict badge from `assessJobV3`, as `/search` does. Guests see plain rows. See question 3.

## Back end

1. **Migration.** Add the `company_size_band` enum, `employers.size_band` (NOT NULL, default `unknown`), `employers.sector` (text, nullable, CHECK that it is one of `EMPLOYER_SECTORS`) and `employers.visa_sponsor` (boolean, nullable: null = not checked). No new table, so `RUNTIME_TABLE_GRANTS` does not change (`employers` is already READ). Doc 04 names the planned column `industry`; this plan calls it `sector` everywhere (question 1).
2. **Catalogue.** Add optional `sizeBand`, `sector` and `visaSponsor` to `seed-data.json` and its validation. Change `seed.ts` so it also updates these fields on existing employers, in the same transaction per employer. The owner fills in the values and checks sponsors against the GOV.UK register by hand. No scraping, and nothing is fetched at runtime.
3. **Pure rules** in `lib/domain/employer-directory.ts`:
   - `EMPLOYER_SECTORS` and `SIZE_BANDS` with their labels
   - `summariseEmployer(jobs)`: work-mode counts, pay count, top published pay, location keys, seniorities, role titles, skills, newest `first_seen_at`
   - `matchesEmployerFilters(summary, filters)`
   - `sortEmployers(entries, sort)`
   - `parseEmployerQuery(searchParams)`: a strict Zod schema with item limits like `searchCriteriaSchema`; unknown values fall back to the defaults

   `sortEmployersByName` stays and is used by the A–Z sort. Role matching reuses `matchRoleTitle`; the top pay uses the D29 comparability rule from `salary-fit.ts`.

4. **Directory query.** Inside one `readCatalogueSnapshot`, read every open UK job on active boards (same rule as `hardJobFilter`) with only these columns: employer id, title, work mode, salary fields, `job_location_keys`, seniority, `first_seen_at`, and the skills from `job_insights`. Never the description or embedding. Reduce in TypeScript to one summary per employer. That is about 150 summaries from a few thousand rows. Cache the summaries with `"use cache"` and `cacheLife("hours")`, since the catalogue changes once a day. Filters, sorts and paging run on the cached summaries, so they add no database work.
5. **Best match for me.** For a signed-in person with a Profile, score the same rows with `assessJobV3` (the `runSearch` path) and count eligible roles per employer. This is uncached, per request, and only when that sort is chosen or the "N roles fit you" line is shown. Measure the cost on the seeded e2e database before turning it on.
6. **Employer jobs query.** Add `lib/jobs/employer-jobs.ts`: `loadEmployerPage(db, { employerId, sort, page, now })` returns the employer header plus one page of jobs. It uses `hardJobFilter`'s rule for the jobs, and selects no embedding (`JobWithoutEmbedding`). An integration test checks it returns the same jobs as `searchJobs` for that employer, as the T22.6 count test does.
7. **Actions.** Add `loadEmployerDirectoryPage(query)` and `loadEmployerPageAction(employerId, sort, page)` in `app/actions/`. They validate input with Zod, call the services and return typed results. Signed-in personalisation reuses `findApplicationStates` and the Profile scoring path that `runSearch` uses.
8. **Cost and limits.** These are database reads only, with no provider fetch, so D55 and the once-a-day board rule hold. Whether the detail page goes behind the `/search` guest rate limit (add `/employers/:employerId` to the `proxy.ts` matcher) is question 4.

## Tests (written first)

- **Unit:**
  - each sort and its tie-breaks, with unknown size and no-pay last
  - day rates and non-GBP pay left out of Highest pay
  - each filter alone and combined
  - role family matching
  - URL parsing fallbacks and limits
  - page clamping after filtering
  - size and sector labels
  - row facts that hide zero counts
- **Integration (pgvector Postgres 17):** the directory's per-employer counts match `searchJobs`, and a filtered employer's jobs match the same `searchJobs` criteria. The sector CHECK rejects an unknown sector. The employer jobs query excludes closed, `non_uk` and inactive-board jobs. The seed updates size and industry on existing employers and is idempotent.
- **Playwright:** keyboard only through `/employers` → filter by sector and remote → sort by pay → next page → employer → job → back (it lands on the same sort and page). Both pages pass axe at 320 px.

## Delivery, in small PRs

1. Migration and seed changes, with size, sector and visa sponsor shown in the current directory rows. The owner fills in the values afterwards.
2. Cached employer summaries, directory paging and the sorts that use job data: A–Z, roles, recent, pay, remote.
3. The filters that use job data: hiring for, location, work mode, shows pay, level, tech stack.
4. The curated filters and the size sort: sector, size, visa sponsor. These go live once the owner has filled in the values.
5. Employer detail page with its jobs list, and directory rows linking to it.
6. Signed-in Save, verdicts, "N roles fit you" and Best match for me, if question 3 says now.
7. Update `CLAUDE.md` (Catalogue coverage, Commands), the design index and the privacy notice if anything new is shown (nothing personal is).

## Questions for the owner

1. **Curated data.** Will you fill in sector, size band and visa sponsor for the 150 employers? Until you do, they show as "Not provided" and sort last. Do you agree to:
   - the four tech size bands, which replace doc 04's micro/small/medium/large?
   - naming the field `sector` rather than `industry`?
   - the sector list above?
2. **Pagination component.** `ResultsPagination` is tied to search criteria. Should I extract a shared `Pagination` (`hrefFor(page)`, `components/ui/`) used by `/search` and both employer pages, or write a second copy for employers the same way?
3. **Personalisation.** Should signed-in Save and verdict badges on the employer page come in the first release, or later?
4. **Rate limit.** Should `/employers/:employerId` count against the guest search limit, as `/jobs/:jobId` does?
5. **Ticket.** The roadmap puts size and industry in V1.5. Should this be a new ticket now, or wait for V1.5?
6. **Visa sponsor.** The register lists legal entity names, which often differ from brand names. Is a hand check per employer, re-checked when the catalogue changes, good enough? Should the badge read "On the sponsor register (checked {date})" so it never claims a role sponsors visas?

## Deferred

These are not in this plan:

- **Funding stage and total raised.** Needs a paid data source, or goes stale quickly.
- **Perks and benefits.** `job_insights.benefits` exists, but the lines are free text per advert. It could become a filter once benefits are normalised to a list.
- **Diversity practices and employer ratings.** No reliable source; never invent them (design 04).
- **Office policy as a company-level fact** (remote-first, office-first). The role-level work-mode counts cover this without a claim we cannot check.
- **Saved filters, and alerts when an employer starts hiring for my role.** Wait for evidence that people use the directory.
