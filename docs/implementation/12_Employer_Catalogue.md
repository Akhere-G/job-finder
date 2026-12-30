# 12 — Employer Catalogue Management

**Status:** Canonical · **Decisions:** [README](README.md) (D15, D46, D55) · **Related:** [ADR-001](adr/001-global-vacancy-ingestion.md), [Data model](04_Database_Schema_and_Data_Model.md#2-v1-tables--catalogue-and-jobs), [Security](09_Security_and_Privacy_Specification.md#ingestion-and-model-boundaries)

BuzzScout searches only a curated catalogue of employers and their public job boards. The catalogue is managed separately from daily vacancy ingestion. Ingestion reads the catalogue and never changes which boards exist.

The planned tables are `employers` and `employer_boards` (D55). One employer can have multiple boards.

## 1. Scope

- Start with **30+ UK-relevant employers** as the V1 target (T1.5, #25) and grow slowly, in steps the board refresh (on-request in V1–V2, daily workflow from V3) and the budget can absorb.
- Providers: Greenhouse, Lever and Ashby. Each provider implements `fetchBoard(board) → CompleteBoardSnapshot`. The adapter returns normalised jobs only when all pages have been validated.
- The aim is useful UK coverage, not the whole market.

## 2. Source of truth

- The catalogue lives in [`lib/employers/seed-data.json`](../../lib/employers/seed-data.json). Each employer has a name, website and one or more boards with a provider, board token and canonical region.
- `npm run db:seed` applies the seed idempotently. It matches employers by normalised name and boards by `(provider, region, board_token)`.
- Boards never come from users, request parameters or job content (see the [security spec](09_Security_and_Privacy_Specification.md#ingestion-and-model-boundaries)). Changes go through a pull request.

## 3. Adding employers

1. **Candidate list.** Employers can be gathered by hand or from publicly available board directories. A directory is used only if its terms allow it; the source and its terms are recorded in the pull request. Directory data is a list of candidates, not catalogue truth.
2. **Validation script.** Run `npm run db:seed:validate`. For each enabled board in the reviewed seed it:
   - fetches the board once through the real adapter, with the standard timeout and retry policy;
   - confirms the response parses;
   - reports the open job count and the number of UK-relevant postings with an approved application link.
3. **UK relevance check.** A board is accepted if at least one current job is classified `uk` or `remote_uk_eligible` (D05), or if the employer has a known UK presence noted in the pull request. Record the evidence for acceptance. Defer boards without UK roles or a verified UK presence.
4. **Duplicate prevention.**
   - UNIQUE (`provider`, `region`, `board_token`) in the database.
   - Check whether a new employer's normalised name or website domain matches an existing seed entry during review. An automated warning is planned.
5. **Terms review.** Each provider's public API terms are reviewed before its adapter is enabled, and again yearly. The review date is recorded in §8.

## 4. Lifecycle of a board

| Situation                                     | Handling                                                                                                                                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fetch succeeds                                | `last_attempt_at`, `last_successful_fetch_at`, `last_fetch_status = ok`; `consecutive_failures` reset to 0                                                                                                                      |
| Fetch fails (timeout, 5xx, 429 after retries) | `last_attempt_at`, `last_fetch_status = error`, error stored without secrets, `consecutive_failures + 1`; `last_successful_fetch_at` unchanged; existing jobs kept and never closed                                             |
| Board returns 404 or an invalid token         | Counted as a failure; after **5 consecutive failures** (configurable) raise an alarm for operator revalidation and disable only after confirming the board is invalid                                                           |
| Board is genuinely empty                      | A successful empty response closes the board's open jobs, same as any successful fetch                                                                                                                                          |
| Employer changes provider                     | Add the new board through the seed. Then retire the old board: `active = false`, `disabled_reason = 'retired'`, its open jobs closed in the same transaction. Keep the two source identities and preserve historical references |
| Employer asks to be removed                   | Disable its boards and close their jobs; hide its jobs from search immediately                                                                                                                                                  |

## 5. Periodic revalidation

- Monthly, the owner runs the validation workflow manually and reviews disabled, failing and non-UK boards.
- Automate periodic reports only if manual review becomes burdensome.
- Revalidation is never part of the daily workflow.

## 6. Responsible API usage

- One successful snapshot per board per London date, with separate controlled validation (D15).
- At most 4 concurrent requests per provider (D11, enforced by the provider-specific Inline Maps).
- 10-second HTTP request timeout and at most two transient task retries within the stage cutoff. Honour `Retry-After` within budget.
- A fixed `User-Agent` naming BuzzScout and a public project URL. It never contains personal contact details.
- Response size and job-count caps per board (see the [security spec](09_Security_and_Privacy_Specification.md#ingestion-and-model-boundaries)).
- If a provider signals overload (repeated 429s), operators lower that branch's configured concurrency. Nothing tries to work around the provider's limits.

## 7. Commercial use and redistribution

- Public availability of an API **does not** grant unrestricted rights to store, display or redistribute its content. Before each provider's adapter is enabled, its terms are checked for storage, display, caching and commercial use, and the result is recorded in §8.
- BuzzScout shows the job title, employer, location, salary when published and the description as plain text. It always names the source and links to the employer's original posting for applying.
- Descriptions are cleared 90 days after a job closes (D44). No bulk export or API offers job content to third parties.
- Removal requests from employers are honoured promptly (§4).
- If a provider's terms forbid the intended use, that provider's adapter stays disabled.

## 8. Provider review log

| Provider   | Terms reviewed                                                                                 | Outcome | Next review |
| ---------- | ---------------------------------------------------------------------------------------------- | ------- | ----------- |
| Greenhouse | Pending · [Job Board API](https://developers.greenhouse.io/job-board.html)                     | —       | —           |
| Lever      | Pending · [Postings API](https://github.com/lever/postings-api)                                | —       | —           |
| Ashby      | Pending · [Public Job Posting API](https://developers.ashbyhq.com/docs/public-job-posting-api) | —       | —           |

## 9. Schema support

See the [shared catalogue schema](04_Database_Schema_and_Data_Model.md#2-v1-tables--catalogue-and-jobs) for employer metadata and boards:

- `provider`, `board_token`, canonical `region` (for provider endpoints that differ by region)
- `active`, `disabled_reason`
- `last_attempt_at`, `last_successful_fetch_at`, fetch status and sanitised error
- `consecutive_failures`, `fetch_lease_expires_at` and `fetch_lease_token` (fencing)

An employer can have several boards on different providers.
