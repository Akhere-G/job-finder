# T22.6 technical spec: catalogue coverage (employer directory and counts)

Ticket: [#254](https://github.com/Akhere-G/job-finder/issues/254). Plan and accepted decisions Q1–Q8: [t22-6-plan.md](t22-6-plan.md). Status: ready to build. The data layer can start now. The UI waits for T22.1 (#249).

## 1. Goal

Show visitors which employers BuzzScout searches, so a short result list makes sense:

- A public `/employers` directory.
- A one-line coverage summary on `/`, `/search` and `/jobs`.
- An empty results state that names the coverage.

## 2. Definitions (from the accepted decisions)

| Term                        | Definition                                                                                                                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Active employer (Q1)        | An `employers` row with at least one `employer_boards` row where `active = true`.                                                                                                                                |
| Open UK job (Q2)            | A `jobs` row with `closed_at IS NULL` and `location_scope <> 'non_uk'`, on an active board. This is the same condition as `hardJobFilter`, without work mode.                                                    |
| Employer last checked (Q3)  | `null` if any of the employer's active boards has `last_successful_fetch_at IS NULL`. Otherwise the minimum `last_successful_fetch_at` across its active boards.                                                 |
| Catalogue checked time (Q4) | `null` if no active board has ever been fetched. Otherwise the minimum `last_successful_fetch_at` across active boards that have been fetched. This is the existing `summariseCoverage().oldestCheckAt` meaning. |

Retired boards (`active = false`) never count anywhere.

## 3. Module layout

| File                                                              | Kind               | Purpose                                                                                                                              |
| ----------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `lib/search/open-uk-job.ts`                                       | pure               | `OPEN_UK_JOB_FILTER`, the shared Drizzle `where` fragment (`closedAt`, `locationScope`, `board.active`). `hardJobFilter` spreads it. |
| `lib/search/catalogue.ts`                                         | change             | The active-boards read also selects `employerId`. `summariseCoverage` also returns `employerCount`.                                  |
| `lib/search/employer-coverage.ts`                                 | new, server        | `readEmployerDirectory(db)` and `readCoverageSummary(db, options)`.                                                                  |
| `lib/domain/employer-directory.ts`                                | new, pure          | `toEmployerLastChecked(boardChecks)` and `sortEmployersByName(rows)`.                                                                |
| `lib/search/response.ts`                                          | change             | `meta.employerCount: count`.                                                                                                         |
| `lib/search/search-service.ts`                                    | change             | Passes `employerCount` through.                                                                                                      |
| `app/actions/coverage.ts`                                         | new, `server-only` | `loadCoverageSummary()` (cached) and `loadEmployerDirectory()` over the real `db`.                                                   |
| `components/catalogue/CoverageLine.tsx`                           | new, server-safe   | The coverage sentence.                                                                                                               |
| `components/catalogue/CatalogueCoverage.tsx`                      | new, async server  | Calls `connection()` and then the cached `loadCoverageSummary()`, renders `CoverageLine`, and renders nothing on error.              |
| `app/employers/page.tsx`                                          | new                | The directory page.                                                                                                                  |
| `app/page.tsx`, `app/search/page.tsx`, `app/jobs/job-results.tsx` | change             | Place the line and the new empty state.                                                                                              |
| `app/SiteFooter.tsx`                                              | change             | Adds the "Employers we cover" link, if T22.2 has not added it already.                                                               |

`lib/domain/*` stays pure (no database or Next.js imports). `lib/search/*` doesn't import Next.js.

## 4. Data contracts

```ts
// lib/search/employer-coverage.ts
export type EmployerDirectoryEntry = {
  employerId: string;
  name: string;
  websiteUrl: string | null; // shown only if https:, see §7
  openUkJobCount: number; // integer ≥ 0
  lastCheckedAt: Date | null; // Q3
};

export type CoverageSummary = {
  employerCount: number; // active employers (Q1)
  oldestCheckAt: Date | null; // Q4
};

export function readEmployerDirectory(
  db: Database,
): Promise<EmployerDirectoryEntry[]>;
export function readCoverageSummary(db: Database): Promise<CoverageSummary>;
```

Both functions throw `SearchDatabaseUnavailableError` (the existing class in `catalogue.ts`) and keep the original error as `cause`. Each runs in a read-only transaction.

`summariseCoverage` keeps its current return values and adds `employerCount`: the number of distinct `employerId` values among the active boards it is given. `BoardCheck` becomes `{ employerId: string; lastSuccessfulFetchAt: Date | null }`.

Search response meta (`lib/search/response.ts`) gains `employerCount: count`. This is additive. The strict schema means every fixture and test that builds a meta object has to add the field.

## 5. Queries

### 5.1 Directory: one grouped query

```sql
SELECT e.id, e.name, e.website_url,
       count(j.id)                                   AS open_uk_job_count,
       bool_or(b.last_successful_fetch_at IS NULL)   AS has_unchecked_board,
       min(b.last_successful_fetch_at)               AS oldest_check_at
FROM employers e
JOIN employer_boards b ON b.employer_id = e.id AND b.active
LEFT JOIN jobs j ON j.board_id = b.id
                AND j.closed_at IS NULL
                AND j.location_scope <> 'non_uk'
GROUP BY e.id
ORDER BY e.name;
```

Write it with the Drizzle query builder (`select … innerJoin … leftJoin … groupBy`). Take the job predicates from the same constants as `OPEN_UK_JOB_FILTER`, written as a SQL-builder `and(isNull(jobs.closedAt), ne(jobs.locationScope, "non_uk"))` next to the relational filter in `open-uk-job.ts`. A unit test asserts that the two forms stay equivalent by running both against the same fixtures (see §10).

- `count(j.id)` comes back from `pg` as a string. Map it with `Number()` and check it with `Number.isSafeInteger`.
- `toEmployerLastChecked` turns `has_unchecked_board` and `oldest_check_at` into `lastCheckedAt`. Doing this in TypeScript keeps the rule testable.
- Final ordering is `sortEmployersByName`: `Intl.Collator("en-GB", { sensitivity: "base" })`, then `employerId` as a tiebreak. SQL `ORDER BY` depends on the database collation, so it isn't used for the final order.

There are 36 employers, roughly 45 boards and a few thousand jobs. The partial index `jobs_open_board_id_idx (board_id) WHERE closed_at IS NULL` serves the join. No migration is needed. Record `EXPLAIN ANALYZE` in the PR.

### 5.2 Summary

`readCoverageSummary` reads active boards with columns `employerId` and `lastSuccessfulFetchAt`, using the same query `readCatalogueWith` already runs, extracted as `readActiveBoards(tx)`. It then calls `summariseCoverage` and returns `{ employerCount, oldestCheckAt }`.

On `/jobs` the same `readActiveBoards` result inside the search's repeatable-read transaction provides `employerCount`. That adds no extra query, and the count is consistent with the results.

## 6. Caching (Q6)

```ts
// app/actions/coverage.ts
import "server-only";
import { cacheLife } from "next/cache";

export async function loadCoverageSummary(): Promise<CoverageSummaryDto | null> {
  "use cache";
  cacheLife("hours");
  …readCoverageSummary(db) → { employerCount, oldestCheckAt: iso | null }
}
```

- The cached value must be serialisable, so the time is sent as an ISO string (`CoverageSummaryDto`).
- **Build safety:** `cacheComponents` would otherwise try to prerender a cached component at build time and reach the placeholder database. `CatalogueCoverage` therefore calls `await connection()` **before** it calls the cached function. The line is rendered at request time. Only the data is cached, per Cloud Run instance, for about an hour.
- **Errors are not cached.** `loadCoverageSummary` lets `SearchDatabaseUnavailableError` propagate out of the cache scope. `CatalogueCoverage` catches it, logs it (§9) and renders `null`.
- `/employers` doesn't use the cache. It calls `connection()` and then `loadEmployerDirectory()`, so the directory is always fresh.
- `/jobs` doesn't use the cache either, because its count comes from the search meta.

## 7. UI

All markup uses T22.1 primitives only: section-led row, card, badge, link styles and tokens. Nothing on these pages is interactive apart from links, so they add no client components.

### 7.1 `CoverageLine`

Props: `{ employerCount: number; checkedAt: string | null; as?: "p" | "span" }`.

| Case                  | Output                                                                |
| --------------------- | --------------------------------------------------------------------- |
| `employerCount === 0` | Renders nothing (`null`)                                              |
| 1, time known         | "Searching **[1 UK tech employer](/employers)**, checked <JobTime>."  |
| N, time known         | "Searching **[N UK tech employers](/employers)**, checked <JobTime>." |
| N, time `null`        | "Searching **[N UK tech employers](/employers)**."                    |

- `JobTime` from `app/jobs/job-presentation.tsx` gives an absolute London time with a `<time dateTime>` element. Move `JobTime` to `components/` if T22.1 hasn't already, because `app/jobs` is route-specific.
- The link has a visible underline, a 44 px target height through inline padding, and the T22.1 focus outline.
- Placement:
  - `/`: under the hero lede, in `<Suspense fallback={null}>`.
  - `/search`: under the lede, in `<Suspense fallback={null}>`.
  - `/jobs`: inside the existing `role="status"` row after the result count, rendered with `as="span"`. The existing "Jobs checked …" range stays.

### 7.2 Empty results (`/jobs`)

> No roles meet all your criteria yet. BuzzScout searches [N UK tech employers](/employers). Try broadening a filter.

- If `employerCount === 0`, this falls back to the current copy: "No roles meet all your criteria yet. Try broadening a filter."
- It stays a `role="status"` notice.

### 7.3 `/employers`

- `metadata`: `{ title: "Employers we cover", description: "The UK tech employers BuzzScout searches." }`. No `robots` override, so the page is indexable (Q8).
- Structure:
  - `h1` "Employers we cover".
  - Lede: the `CoverageLine` text built from the directory rows, so it never disagrees with the list.
  - `<ul role="list" aria-label="Employers">`, one `<li>` section-led row per employer:
    - Left: `h2` with the employer name. If `websiteUrl` parses with `protocol === "https:"`, the name links there with `rel="noopener noreferrer"`. Otherwise the name is plain text.
    - Right: "{n} open UK roles" ("1 open UK role" when n is 1, "No open UK roles right now" when n is 0), then "Checked <JobTime>" or "Not checked yet".
- Wrap with `[overflow-wrap:anywhere]`. Below 640 px the row stacks with the heading first. There is no horizontal scrolling at 320 px.

| State   | Render                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------- |
| Loading | `<p role="status">Loading employers…</p>` (Suspense fallback)                                     |
| Error   | `<p role="status">We couldn't load the employer list. Try again.</p>` plus a link to `/employers` |
| Empty   | "No employers are being searched right now."                                                      |
| Success | The list                                                                                          |

Partial coverage, rate limiting and offline states don't apply: the page has no per-IP limit and isn't covered by `proxy.ts`. Unchecked employers are already shown row by row.

## 8. Security and privacy

- These tables hold catalogue data only, with no personal data. The page needs no authentication and doesn't touch a session.
- Employer names and URLs come from the reviewed seed (D55), but are still rendered as text. Website links are allowed only for `https:` URLs.
- The new route takes no user input, so it needs no validation.
- The isolation matrix in `__tests__/integration/security/v2-isolation-matrix.test.ts` covers `app/api` only. No API route is added, so the matrix doesn't change.

## 9. Observability

- `CatalogueCoverage` and the `/employers` error path both log `{ code: "COVERAGE_UNAVAILABLE", errorClass }`. Use the existing `log-failure` style (code and error class only).
- There is no request ID on these pages, so no request ID is logged. This matches how the server-component pages log today.

## 10. Tests (written first, per the tdd-workflow)

**Unit (`__tests__/unit/`)**

- `employer-directory.test.ts`:
  - `toEmployerLastChecked`: all boards checked gives the minimum time; one unchecked board gives `null`.
  - `sortEmployersByName`: comparison ignores case and accents, with `employerId` as the tiebreak.
- `catalogue.test.ts` (extend): `summariseCoverage` counts distinct employers across several boards and returns 0 for no boards.
- `CoverageLine.test.tsx`: the four rows of the §7.1 table, plus the link `href`.
- `job-results` empty state: with N > 0 it shows the link; with N = 0 it shows the fallback copy.

**Integration (`__tests__/integration/search/employer-coverage.test.ts`)**, built with `testFactories`:

1. An employer with one active and one retired board: only jobs on the active board are counted.
2. An employer with only retired boards is absent from the directory and from `employerCount`.
3. Closed jobs and `non_uk` jobs are not counted. `uk`, `remote_uk_eligible` and `unknown` jobs are counted.
4. An employer with an active board and no jobs appears with count 0.
5. `lastCheckedAt` follows Q3, and `oldestCheckAt` follows Q4.
6. Directory and search agree: for each employer, the open UK count equals the number of jobs `searchAndRankJobs` can return for that employer with `workMode: "unspecified"`. This guards against the two filters drifting apart.
7. `runSearch` meta includes the right `employerCount`. Extend `search-service.test.ts`.

**Playwright (`e2e/employers.spec.ts`, seeded, `E2E_DATABASE_URL`)**

- A search that matches nothing shows the coverage link in the empty state. Following it lands on `/employers` with the `h1` "Employers we cover".
- The directory lists the seeded active employers with their counts, and the seeded employer whose boards are all retired is absent.
- Run axe at 320 px on `/employers` and `/`, and assert `document.documentElement.scrollWidth <= 320`.
- Note in the report: the seeded specs don't run in CI yet, because `E2E_DATABASE_URL` is unset there.

## 11. Delivery

- **PR 1 (now):** §3–§5 data layer, `employerCount` in the search meta, and the unit and integration tests. No visible change.
- **PR 2 (after T22.1 merges):** §6–§7 UI, caching, the footer link (if T22.2 hasn't added it) and the Playwright tests. `Closes #254`.
- **CLAUDE.md:**
  - Add `readEmployerDirectory`, `readCoverageSummary`, `OPEN_UK_JOB_FILTER` and `CoverageLine` to "Reusable code".
  - Add a T22.6 bullet under "Guest search and ingestion maintenance".
  - Add a note on the first `"use cache"` use and the `connection()`-before-cache rule.
- **Definition of done:** lint, typecheck, format check, unit and integration tests (pgvector Postgres 17), build and e2e all pass. Report anything that couldn't be run.

## 12. Out of scope

- Per-employer pages, filtering by employer, showing provider names.
- Changes to ingestion or board status.
- The landing and footer redesigns (T22.3, T22.2), apart from placing the line and adding the link.
