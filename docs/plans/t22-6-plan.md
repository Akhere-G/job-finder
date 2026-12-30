# T22.6 plan: catalogue coverage (employer directory and counts)

Ticket: [#254](https://github.com/Akhere-G/job-finder/issues/254), `docs/plans/v3.5-tickets.json` T22.6. P0, size M, epic design-alignment.

## What the ticket asks

1. A `/employers` page that lists active employers with their open UK job counts and last checked time.
2. A line reading "Searching N UK tech employers, checked <time>" on the landing page (`/`), on `/search` and on `/jobs`.
3. When there are no results, the message names the coverage and links to `/employers`.

Acceptance: counts and times come from the database, retired boards are left out, the pages use only T22.1 components, and everything is accessible at 320 px.
Tests: an integration test of the coverage query, plus a Playwright test that the empty state links to the directory and an axe check at 320 px.

## Dependencies and sequencing

- **T22.1 (#249) and T22.2 (#250) are still open.** The ticket depends on T22.2 and must use only T22.1 components (section-led rows, cards, badges).
- The data layer (steps 1–2 below) does not depend on either of them, so it can land first.
- Build the UI (steps 3–6) after T22.1 is merged. Until then, markup written against today's `components/ui/` would have to be redone.
- The footer link "Employers we cover" is listed in T22.2's scope. Whichever of T22.2 and T22.6 lands second adds the link to `app/SiteFooter.tsx`.

## Decisions

The ticket left these open. The owner accepted every recommendation below on 24 Dec 2026.

| #   | Question                                                | Decision                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1  | What counts as an "active employer"?                    | An employer with at least one `employer_boards.active = true` row. Employers whose boards have all been retired are left out.                                                                                                                                                                                                                                                                                                        |
| Q2  | Which jobs count as an "open UK job"?                   | `closed_at IS NULL`, `location_scope <> 'non_uk'` and an active board. This matches `hardJobFilter` in `lib/search/search-jobs.ts`, so the count matches what search can return. `unknown` scope is included, as it is in search.                                                                                                                                                                                                    |
| Q3  | An employer's "last checked" when it has several boards | The **oldest** `last_successful_fetch_at` across its active boards, or "Not checked yet" if any of its active boards has never been fetched. This is honest in the same way as `summariseCoverage`.                                                                                                                                                                                                                                  |
| Q4  | Which time the "checked <time>" line shows              | The oldest successful check across all active boards (the existing `oldestCheckAt` meaning). It uses the absolute `JobTime` format, so the same wording appears everywhere.                                                                                                                                                                                                                                                          |
| Q5  | Should employers with 0 open UK jobs be listed?         | Yes, with "No open UK roles right now". The directory shows what BuzzScout searches, not only who is hiring.                                                                                                                                                                                                                                                                                                                         |
| Q6  | Caching on `/` and `/search`                            | These pages read no data today. Stream the line in under `<Suspense>` so the page shell stays instant, and wrap the read in `"use cache"` + `cacheLife("hours")` (`cacheComponents` is already on). That way a Neon cold start never delays the landing page, and boards refresh only daily anyway. This would be the first use of `"use cache"` in the repo. The alternative is `connection()` with a database read on every visit. |
| Q7  | What `/employers` shows if the database fails           | The page says "We couldn't load the employer list. Try again." The coverage line is left out on `/`, `/search` and `/jobs`. A failed read never breaks those pages.                                                                                                                                                                                                                                                                  |
| Q8  | Sort order and indexing                                 | Employers by name A–Z (locale compare, `en-GB`). The page is indexable, because it holds catalogue data only and no personal data.                                                                                                                                                                                                                                                                                                   |

## Steps (TDD: test-author, then implementer, then reviewer, per `.claude/skills/tdd-workflow`)

### 1. Coverage query (`lib/catalogue/` or `lib/search/coverage.ts`)

- `readEmployerCoverage(db)` makes one read-only query: `employers` join active `employer_boards`, left join open UK `jobs`, grouped by employer. It returns `{ employerId, name, websiteUrl, openUkJobCount, lastCheckedAt: Date | null }[]`.
- `summariseEmployerCoverage(rows)` is pure and returns `{ employerCount, oldestCheckAt }`. Use the board-level times for `oldestCheckAt`, as `summariseCoverage` does, so a board that was never fetched isn't hidden.
- The predicates `closed_at IS NULL`, `location_scope <> 'non_uk'` and `board.active` come from one shared definition, so the directory and search can't drift apart. Either extract them from `hardJobFilter`, or have both call one helper.
- Errors are wrapped like `SearchDatabaseUnavailableError` (reuse it, or add a sibling class).
- Performance: there are 36 employers and the partial index `jobs_open_board_id_idx (board_id) WHERE closed_at IS NULL` already exists. No migration is needed. Check with `EXPLAIN` on the dev database.

**Integration tests** (`__tests__/integration/search/employer-coverage.test.ts`, with `testFactories`):

- An employer with one active and one retired board: only jobs on the active board are counted.
- An employer whose only board is retired is not listed.
- Closed jobs and `non_uk` jobs are not counted. `uk`, `remote_uk_eligible` and `unknown` jobs are counted.
- An employer with an active board and no jobs is listed with count 0.
- `lastCheckedAt` is the oldest successful fetch across the employer's boards, and `null` if any board was never fetched.
- Unit test of `summariseEmployerCoverage` (pure).

### 2. Server entry points

- `app/actions/coverage.ts` (`server-only`) exposes `loadEmployerDirectory()` and `loadCoverageSummary()` over the real `db`. UI code never imports `db/`.
- The `"use cache"` + `cacheLife("hours")` wrapper goes on `loadCoverageSummary` only. The directory page can read fresh data.
- `/jobs` already has `boardsChecked` and `oldestCheckAt` in `result.meta`, but that counts **boards**, not employers. Choose one:
  - (a, chosen) Add `employerCount` to the search response meta (`lib/search/response.ts`, `search-service.ts`), read in the same repeatable-read transaction. This is recommended: it is consistent with the results and needs no extra round trip.
  - (b) Call `loadCoverageSummary()` separately on `/jobs`.

### 3. `CoverageLine` component (`components/catalogue/CoverageLine.tsx`)

- Props are `{ employerCount, checkedAt: string | null }`. It renders "Searching {N} UK tech employers, checked <JobTime/>." and links "{N} UK tech employers" to `/employers`. With no check time it renders "Searching {N} UK tech employers." With N = 0 it renders nothing.
- Use singular wording when N = 1 ("employer").
- Use a plain `<p>`, not `role="status"`, on `/` and `/search`. On `/jobs` it goes inside the existing results status region.
- Unit test: the wording for N = 0, 1 and many, with and without a time, and that the link goes to `/employers`.

### 4. Place the line

- `/` (`app/page.tsx`): below the hero lede, inside `<Suspense fallback={null}>`. T22.3 (landing) mentions "Trust line with the live employer count from T22.6", so keep the component reusable for that.
- `/search` (`app/search/page.tsx`): under the lede, inside `<Suspense fallback={null}>`.
- `/jobs` (`app/jobs/job-results.tsx`): in the status row next to the result count. Keep the existing "Jobs checked …" range, which describes the results shown. The coverage line describes the whole catalogue.

### 5. Empty results state (`app/jobs/job-results.tsx`)

Replace the current empty-state copy with copy that names the coverage, for example:

> No roles meet all your criteria yet. BuzzScout searches [36 UK tech employers](/employers); try broadening a filter.

Keep the copy factual (design 04: no invented claims). Run it past the owner if design 04 has wording for this.

### 6. `/employers` page (`app/employers/page.tsx`)

- `metadata`: title "Employers we cover". Indexable.
- `h1` "Employers we cover", then a lede made from the coverage line. Below that, a list of **section-led rows** from T22.1: the employer name on the left (with a link to `websiteUrl` only when it is an `https:` URL, `rel="noopener"`); on the right, "{n} open UK roles" (or "No open UK roles right now") and "Checked <JobTime/>" (or "Not checked yet").
- Use `<ul role="list">` and `<li>` with an `h2` per employer, or a `<dl>` per row. Pick whichever the T22.1 row component supports.
- The page streams under `<Suspense>` with "Loading employers…" (`role="status"`). The error state follows Q7. With no active employers, the empty state reads "No employers are being searched right now."
- At 320 px the rows stack, the heading comes first and nothing scrolls sideways (`[overflow-wrap:anywhere]` as on `/jobs`).
- No count percentages or charts (D17).

### 7. Playwright (`e2e/employers.spec.ts`, seeded journey with `E2E_DATABASE_URL`)

- Run a search that matches nothing, check that the empty state shows the coverage link, follow it and land on `/employers` with the `h1` focused or visible.
- `/employers` lists the seeded employers with counts. A seeded retired board's employer is missing.
- Run axe (`@axe-core/playwright`) on `/employers` and on `/` at 320 px, and check that nothing scrolls sideways.
- Note: the seeded journeys don't run in CI yet, because `E2E_DATABASE_URL` is unset there. Run them locally and say so in the report.

### 8. Docs and wrap-up

- Add the coverage query and `CoverageLine` to the CLAUDE.md "Reusable code" section, and a short entry under "Guest search and ingestion maintenance".
- Add a line about `"use cache"` to CLAUDE.md, because it would be the first use of the pattern.
- Run lint, typecheck, format check, unit, integration (Postgres 17 pgvector), build and e2e before calling the ticket done. Use `Closes #254` only when every acceptance criterion is met.

## Out of scope

- The footer redesign (T22.2) and the landing page redesign (T22.3), apart from placing the line.
- Per-employer detail pages, filtering search by employer, provider names on the directory.
- Changes to ingestion or which boards are active (tech-only ingestion is a separate V3.5 ticket).

## Risks

- **Drift between directory counts and search.** Mitigation: the shared predicate in step 1.
- **The landing page becomes dynamic or waits on Neon.** Mitigation: Q6 (Suspense plus a cache).
- **Rework if T22.1 changes the row component.** Mitigation: build the UI after T22.1 merges.
