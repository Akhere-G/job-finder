# BuzzScout V2 sprint plan

**Status:** Draft for the owner's approval. The owner implements the tickets; agents assist on request.
**Tickets:** source of truth for ticket text is [`v2-tickets.json`](v2-tickets.json). GitHub issues sit in milestone "V2 — accounts and saved searches".
**Updated:** 1 December 2026 (aligned with ADR-004 to ADR-007, D50–D52, D57)
**Decisions:** [`../implementation/README.md`](../implementation/README.md). Every "Dnn" refers to it.
**Sizes:** S = under half a day, M = about a day, L = two to three days. No calendar dates until a weekly time budget is set.
**Prerequisite:** V1 is done and its beta has run. V1.5 is not a prerequisite (D36).

## 1. V2 objective

A guest who finds BuzzScout useful can keep what they've built up. They complete four onboarding steps as a guest, sign up, confirm a few career fields, and immediately see the first results of their first saved search. They can add more independent searches, edit them, run them on demand and look back at each search's past results. Saved jobs and a personal application tracker are kept in the account, and browser saves are imported after confirmation. A user can delete their account.

**Beta question:** will users return and keep several searches? (≥ 60% of testers complete onboarding, ≥ 3 return within 7 days, at least half create a second search, each tracks one application, no P0/P1 bugs. See `10`.)

### In scope

1. Better Auth with UUID IDs: email/password, Google, password reset, non-blocking verification (D33), sessions.
2. Resend for password reset and verification only (D32).
3. Guest-first onboarding (D31) that creates the Profile, first saved search and first run.
4. A career Profile (summary, skills, years of experience) separate from search criteria; `/settings` with Profile and Delete account (D37).
5. Any number of independent saved searches: create, edit (with `criteria_version`), pause, resume, archive, delete (D50).
6. Search runs executed in-process by `lib/matching`, with stored JobMatches, latest results and history (D49, D51, D57).
7. Applications as the user's own records; server-side saves; `/applications`; "Role closed" (D16).
8. Import of browser-local saves after confirmation.
9. Self-service account deletion (D34), tenant-isolation tests, auth rate limits (D38), updated privacy notice.
10. Beta metrics from logs and the database only (D35).

### Excluded from V2

| Excluded                                                                                                       | When              | Reason                                 |
| -------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------- |
| Advanced filters (employment type, industry, size, sponsorship)                                                | V1.5              | D36                                    |
| Embeddings, hybrid ranking, Step Functions, Lambdas, SQS, Terraform, scheduled runs, `/signals`, email digests | V3                | D36, ADR-002                           |
| Reruns after Profile edits                                                                                     | V3                | Rules scoring doesn't read the Profile |
| Data export                                                                                                    | V4                | D34                                    |
| LLM reranking, CV upload                                                                                       | V5, with evidence | ADR-009                                |
| Alert or marketing emails                                                                                      | V3 digests only   | D25, D54                               |
| Analytics SDK or cookies beyond the session cookie                                                             | Not planned       | D35                                    |

## 2. V2 architecture

Still one Next.js app on Cloud Run with Neon (D01, D02). Better Auth runs inside the app at `/api/auth/*`. `lib/matching` is written without Next.js imports so V3 can call it from a Lambda unchanged.

```
Guest: / ──► /onboarding (4 steps, criteria draft in localStorage buzzscout:onboarding:v1)
              │ "See jobs" ─► /jobs?criteria   (V1 guest search)
              ▼
         /sign-up (email+password or Google) ──► Better Auth ──► Resend (verification)
              ▼
         /onboarding/complete: confirm career fields
              ▼
         POST /api/onboarding (txn: Profile + SavedSearch + pending SearchRun)
              └─► executeSearchRun (in-process, 12 s) ─► /searches/[searchId] with first results
              ▼
         browser saves? ──► import dialog ──► POST /api/imports/saved-jobs

Signed-in user:
  /searches ─► create / edit criteria / resume / run now ─► SearchRun ─► executeSearchRun ─► results + history
  Save toggle ─► PUT /api/applications/:jobId
  /settings ─► PUT /api/profile · delete account
```

### Folder additions

```
lib/auth/          Better Auth instance (server-only), session helpers, auth client wrapper
lib/email/         Resend sender; reset and verification templates
lib/domain/        + canonical criteria, default search name, application transitions
lib/accounts/      onboarding completion, profile service
lib/searches/      saved-search service (criteria hash and version)
lib/matching/      SearchRun lifecycle and executeSearchRun (no Next.js imports)
lib/applications/  saves, status, import, listing
lib/metrics/       activity days and beta metrics queries
components/        + AuthForm, OnboardingSteps, SavedSearchCard, RunHistory, ApplicationStatusSelect, ConfirmDialog
```

## 3. Database (V2)

From `04_Database_Schema_and_Data_Model.md` §4, in the migration order of §10:

1. Better Auth tables (UUID IDs; extra nullable `first_name`, `last_name`).
2. `profiles` (summary, skills, years_experience, version, onboarded_at).
3. `saved_searches` (criteria, criteria_hash, criteria_version, status, alerts_enabled).
4. `search_runs`, then `saved_searches.latest_search_run_id`, then `job_matches`.
5. `applications` (`not_applied` / `applied` / `user_withdrew` / `company_rejected`; `opened` / `saved` / `dismissed`; no scores).
6. `user_activity_days`.

Every user-owned table cascades on user deletion. `jobs` rows referenced by matches or applications are never deleted.

## 4. API (V2)

As in `05_API_Specification.md` §2 (V2 rows), §4, §5 and §6. Run-triggering mutations accept `Idempotency-Key`. Unauthenticated calls return 401; another user's resource returns 404.

## 5. Frontend (V2)

New routes (D03): `/onboarding`, `/onboarding/complete`, `/sign-up`, `/sign-in`, `/forgot-password`, `/reset-password`, `/searches`, `/searches/new`, `/searches/[searchId]`, `/applications`, `/settings`. `/saved` switches to server data when signed in. Signed-in navigation: Search, Searches, Saved, Applications, account menu (Settings, Sign out). Guests keep the full V1 experience.

Every data screen keeps the V1 states and adds: signed out, session expired, saving, saved, save failed with retry, run pending, run superseded, run failed, and "Role closed".

## 6. Implementation order (vertical slices)

1. **A — Accounts foundation:** T6.1 (any time) · T6.2 → T6.3 → T6.4
2. **B — Sign-up and sign-in:** T7.1 → T7.2 → T7.3
3. **C — Profile and searches schema, guest onboarding:** T8.1 → T8.2
4. **D — Runs and saved searches:** T9.1 → T9.2 → T9.3, then T8.3 → T8.4
5. **E — Saves and tracking:** T10.1 → T10.2 → T10.3 → T10.4 → T10.5 → T10.6
6. **F — Privacy and release:** T11.1 → T11.2 → T11.3 → T11.4 → T11.5 → T11.6

T11.5 may start any time after slice B. Each new owner-scoped endpoint adds its isolation tests in its own ticket; T11.4 is the final audit.

## 7. Tickets

### E6 — Accounts foundation

**T6.1 Design the sign-up, sign-in and password reset screens** · P0 · S · depends: none

_As the owner, I have approved designs for the sign-up, sign-in and password reset screens before they are built._ There are no mockups for the auth screens. They must follow the existing visual direction and copy rules (design docs 02–04).

- Design sign-up (email and password, or Google), sign-in, forgotten password and set new password screens.
- Include the 16+ age confirmation on sign-up (D12) and a link to the privacy notice.
- Write the copy for every error: wrong password, email already used, weak password, expired link, Google sign-in cancelled.
- Show every state: empty, typing, submitting, error, success.
- **AC:** Each screen has a layout, copy for every error and every state. Copy never reveals whether an email address is registered. The owner has approved the designs.
- **Tests:** Not applicable (design ticket). The designs are reviewed against the accessibility checklist in design 04.

**T6.2 Add auth configuration and an email sender** · P0 · S · depends: V1 T0.3

_As a developer, I can send password reset and verification emails through Resend, with configuration checked at startup._ Better Auth needs secrets and an email sender. Resend is the chosen provider (D32). All configuration goes through `lib/config`.

- Add `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY` and `EMAIL_FROM` to `lib/config` and `.env.example`.
- Create `lib/email` that calls the Resend HTTP API with `fetch`: 10 s timeout, one retry on a 5xx or timeout, clear errors.
- Add two plain templates: password reset and email verification.
- **AC:** Startup fails with a clear message when a value is missing. Emails contain only the link and fixed copy. Email addresses and tokens are never logged.
- **Tests:** Unit tests with Resend mocked at the HTTP boundary: success, 5xx then success, timeout, 4xx (no retry). Config tests for missing and malformed values.

**T6.3 Set up Better Auth** · P0 · M · depends: T6.2, V1 T0.2

_As a user, I can create an account with email and password or Google, and reset my password._ Better Auth handles accounts, sessions and passwords so we never store credentials ourselves. Security rules are in D33, D38 and spec 09 §3.

- Install Better Auth (pinned version) with the Drizzle adapter and UUID IDs; generate and commit its tables.
- Mount the handler at `/api/auth/[...all]`.
- Email and password sign-up with a verification email that does not block sign-in (D33). Password reset through `lib/email`.
- Google sign-in. Link Google only into an existing account whose email is verified; otherwise refuse with "sign in with your password or reset it".
- Turn off Better Auth's IP and user-agent tracking and its own rate limiter. Use the V1 rate limiter (D11, D58) on sign-in, sign-up, reset and verification (D38).
- Cookies: `Secure`, `HttpOnly`, `SameSite=Lax`. Set trusted origins. Enable user deletion (used by T11.1).
- **AC:** Google-only users have no password. Google sign-in never links to an unverified password account. Sessions store no IP address or user agent. Reset links work once and expire. The reset request responds the same for known and unknown emails. Users can sign in before verifying their email. Only the auth client code reaches the browser bundle.
- **Tests:** Integration tests against the test database with email mocked: sign up, sign in, sign out, unverified sign-in, reset (used once, reused, expired), unknown email, Google linking rules. Rate-limit tests on each auth endpoint.

**T6.4 Add session helpers and a cross-user test harness** · P0 · S · depends: T6.3

_As a developer, I can get the signed-in user on the server and test that users can't reach each other's data._ Every V2 route needs the current user from the session, never from the client. Each later ticket adds its own isolation tests using this harness.

- `lib/auth/session.ts` (server-only): `getUser()` and `requireUser()`. Routes return 401; pages redirect to `/sign-in?next=…`.
- Only accept a `next` value that is a same-site relative path.
- Test helpers: create signed-in users A and B and make requests as either.
- Record one `user_activity_days` row per user per UTC day on signed-in requests (D35).
- **AC:** `next` rejects absolute and protocol-relative URLs. Helpers never trust a user ID sent by the client. Recording activity never blocks or fails a request.
- **Tests:** Unit tests for `next` validation. Integration tests for 401, the redirect, and one activity row per day.

### E7 — Sign-up and sign-in

**T7.1 Build the sign-up and sign-in pages** · P0 · M · depends: T6.1, T6.4

_As a visitor, I can create an account or sign in with email and password or Google._ Builds the screens designed in T6.1 on top of Better Auth (T6.3).

- `/sign-up` and `/sign-in` with `AuthForm`, using the Better Auth client.
- Google button on both pages.
- 16+ confirmation checkbox on sign-up, linked privacy notice.
- After success, go to the `next` page, `/onboarding/complete` if there is an onboarding draft, or `/searches`.
- **AC:** Errors are shown inline and announced to screen readers. The form keeps the typed email after an error. Works at 320 px and with the keyboard only.
- **Tests:** Component tests for each state. Playwright: sign up, sign out, sign in; Google flow with a mocked provider. Axe checks.

**T7.2 Build the password reset flow** · P0 · M · depends: T7.1

_As a user who forgot my password, I can reset it by email._ Uses Better Auth's reset endpoints and the email sender from T6.2.

- "Forgot password" page that asks for an email address.
- Set-new-password page opened from the email link.
- After a reset, sign out all other sessions.
- **AC:** The confirmation message is the same whether or not the email exists. An expired or used link explains how to request a new one.
- **Tests:** Playwright reset flow with the email captured by a test double. Expired and reused link cases.

**T7.3 Add signed-in navigation and protected pages** · P0 · S · depends: T7.1

_As a signed-in user, I see my account pages in the navigation, and signed-out visitors are sent to sign in._ Navigation for V2 is listed in the roadmap and UI spec §2.

- Signed-in header: Search, Searches, Saved, Applications and an account menu (Settings, Sign out).
- Landing gains "Sign in" and "Get started" (→ `/onboarding`).
- Protected pages redirect signed-out visitors to `/sign-in?next=…`.
- After sign-in, a user with no profile and no draft is sent once to `/onboarding`.
- A session that expires mid-action shows a sign-in prompt and keeps form input where possible.
- **AC:** Guests keep the full V1 experience. Navigation labels match route names (D03).
- **Tests:** Component tests for both headers. Playwright: protected page while signed out → sign in → back to the page.

### E8 — Onboarding and profile

**T8.1 Add the Profile and saved search tables** · P0 · M · depends: T6.3

_As a developer, I can store a user's career Profile and any number of saved searches, and the same criteria always give the same hash._ A Profile describes the candidate (summary, skills, years of experience). A saved search describes what they are looking for. They are separate (ADR-005). Tables: data model §4.

- Migration for `profiles`: summary, skills, years_experience, version, timezone, onboarded_at.
- Migration for `saved_searches`: name, criteria (jsonb), criteria_hash, criteria_version, status (`active`, `paused`, `archived`), alerts_enabled. The `latest_search_run_id` column is added in T9.1.
- Pure functions in `lib/domain`: `canonicaliseCriteria()` and `defaultSavedSearchName()` (D06).
- `criteriaHash()` (SHA-256 of stable JSON) in `lib/searches`.
- **AC:** Canonicalising lowercases, trims, removes duplicates and sorts roles and skills. Key order never changes the hash. Names are 1–80 characters after trimming. A user can have several active searches. `criteria_version` and `profiles.version` start at 1. All constraints in data model §4 exist.
- **Tests:** Unit tests: reordered or differently cased criteria give one hash; default names and truncation. Integration tests that break each constraint.

**T8.2 Build guest onboarding at /onboarding** · P0 · L · depends: T7.3, T8.1

_As a guest, I can answer four questions and see matching jobs before creating an account._ Onboarding comes before sign-up (D31). The steps collect search criteria only; career fields come after sign-up in T8.3.

- Four steps with `OnboardingSteps`: Role, Location, Salary, Must-haves. Same fields and validation as `/search`.
- Save the draft after each step in `localStorage` key `buzzscout:onboarding:v1` (versioned; discard corrupt data).
- Resume where the user left off; allow back and skipping optional fields.
- The last step offers "See jobs" (→ `/jobs?criteria`) and "Create an account to keep this" (→ `/sign-up?next=/onboarding/complete`).
- Signed-in users who already onboarded are sent to `/searches`.
- **AC:** Step errors are announced; progress is shown as text and with `aria-current`. The draft holds only criteria (no name or email). Private browsing and storage errors don't crash the page. Works at 320 px.
- **Tests:** Unit tests for the draft store. Component tests per step. Playwright: full flow as a guest, including a reload halfway.

**T8.3 Finish onboarding after sign-up** · P0 · M · depends: T8.2, T9.1

_As a new user, after signing up I confirm a few career details and immediately see the first results of my first saved search._ This turns the guest draft into a Profile, a first saved search and its first run (D31, API spec §4). The run uses the matching service from T9.1.

- `POST /api/onboarding` takes `{ criteria, profile }` and an `Idempotency-Key` header.
- In one transaction: create the Profile, the first saved search (default name, `active`) and a pending search run (`trigger = created`), and set `onboarded_at`. Then run the search in-process.
- `/onboarding/complete` asks for career fields (summary, skills, years of experience), pre-filled from the draft, then posts.
- On success: clear the draft, then show the import step (T10.6) or `/searches/[searchId]` with the first results.
- If the user already onboarded (409), offer "Save as another search" (→ `POST /api/saved-searches`) or "Discard".
- **AC:** A second call returns 409 and creates nothing. Nothing is saved or discarded without the user's choice. On failure the draft is kept and the user can retry. The Google redirect doesn't lose the draft. Replaying the same `Idempotency-Key` returns the original result.
- **Tests:** Route integration tests: 201, 409, 422, 401, rollback, replay. Playwright: guest onboarding → sign up → career fields → first results; repeat onboarding → save as another search → two active searches.

**T8.4 Add the Profile API and the Settings Profile section** · P1 · M · depends: T8.3

_As a user, I can view and edit my career Profile in Settings._ Editing the Profile never changes saved searches (ADR-005). In V2 the rules scorer doesn't use the Profile, so editing it doesn't rerun searches; that starts in V3.

- `GET` and `PUT /api/profile` with `expectedVersion` (API spec §4).
- Increase `profiles.version` only when summary, skills or years of experience change.
- Minimal `/settings` page with a Profile form (D37).
- `/searches/new` pre-fills skills and years of experience from the Profile.
- **AC:** `GET` with no profile returns 404 `PROFILE_NOT_FOUND`. `PUT` creates the profile if it's missing. A stale `expectedVersion` returns 409. Saved searches are never changed.
- **Tests:** Route tests: 404, create on first PUT, 409 on a stale version, version rules, user B can't read or edit user A's profile. Component tests for the form states.

### E9 — Saved searches and runs

**T9.1 Add search runs, job matches and the matching service** · P0 · L · depends: T8.1, V1 T2.3, V1 T2.4

_As a user, every time my saved search runs, BuzzScout records the criteria it used and the jobs it found._ Each run stores its own final top 10–20 results so users can see history (ADR-006). One function runs a whole search (ADR-004). In V2 it runs inside the web app; in V3 the same code runs in a Lambda, so it must not import Next.js. Concurrency rules: D57 and technical design §6.

- Migrations for `search_runs` and `job_matches`, and the `saved_searches.latest_search_run_id` foreign key (data model §4).
- `createSearchRun(searchId, trigger, idempotencyKey)`: stores a snapshot of the criteria; the idempotency key is unique.
- `executeSearchRun(runId)` in `lib/matching`:
  1.  Claim the run with a conditional `UPDATE` and a short lease. If nothing is claimed, stop.
  2.  Refresh stale boards, filter and score with the V1 search code; keep the top 20.
  3.  In one transaction, lock the saved search. If it is no longer `active` or its `criteria_version` changed, mark the run `superseded` and save nothing.
  4.  Otherwise insert the job matches, mark the run `complete`, and move `latest_search_run_id` to this run only if it was requested later than the current latest run.
- **AC:** Two workers running the same run at once complete it only once. Pausing or editing a search during a run leaves the run `superseded` with no matches. A completed run always has its matches. The latest run pointer never moves to an older run. Reusing an idempotency key returns the existing run. Matching never writes to `applications`.
- **Tests:** Integration tests with a fixed clock for each criterion, including concurrent claims and runs finishing out of order. Unit tests for top-N selection and tie-breaking.

**T9.2 Build the saved searches and runs API** · P0 · M · depends: T9.1, T6.4

_As a user, I can create, edit, pause, archive, delete and run my saved searches, and read their past runs._ Routes and shapes are in API spec §2, §4 and §5. A criteria change creates a new run in the same transaction (D42).

- `GET` and `POST /api/saved-searches`: list (active first) and create. Creating a search also creates and runs its first search run.
- `GET`, `PATCH`, `DELETE /api/saved-searches/:searchId`. `PATCH` can change the name, the criteria (with `expectedCriteriaVersion`), the status, or both.
- A criteria change increases `criteria_version` and creates a `criteria_changed` run in the same transaction. Resuming a paused search creates a run.
- `POST …/runs` (run now): needs an `Idempotency-Key` header and is rate limited per user.
- `GET …/runs` (history, cursor pagination) and `GET …/runs/:runId` (ranked results, with the user's saved or applied state for each job).
- **AC:** Criteria are checked with the shared schema; names follow D06. Creating a search never changes another search. Renaming or pausing doesn't change `criteriaVersion`. A stale `expectedCriteriaVersion` returns 409. Running a paused search returns 409 `SEARCH_NOT_ACTIVE`. User B gets 404 for every one of user A's searches and runs.
- **Tests:** Route integration tests per status: 200, 201, 401, 404, 409, 413, 422, 429. Isolation tests for every method. Replay of the same key, and reuse of a key with a different body.

**T9.3 Build the saved search pages with results and history** · P0 · L · depends: T9.2, T7.3

_As a user, I can manage my saved searches and see each one's latest results and past runs._ Uses the Preferences mockup for the editor (design 02 §08). Previous results stay visible while a new run is working.

- `/searches`: a card per search with name, criteria summary, status, last run time and result count, and the actions Run now, Edit, Pause or Resume, Archive. Archived searches sit in a collapsed section.
- `/searches/new` and the editor at `/searches/[searchId]`.
- `/searches/[searchId]` shows the latest results (job cards with reasons, missing information, save toggle and application status) and a list of past runs.
- Opening a past run shows its stored results and the criteria it used.
- "Save this search" on `/jobs`: signed in → create the search and open it; guest → `/sign-in?next=` with the criteria in the URL.
- **AC:** Running and editing show a pending state and announce when results are ready. Superseded and failed runs are labelled and never shown as results. Older results stay visible, with their date, while a new run is in progress. Empty, no-results and partial-coverage states follow design 04. Delete asks for confirmation; Archive is the default action.
- **Tests:** Component tests for each state. Playwright: create → run → edit criteria → history shows both runs → pause → archive; guest "Save this search" through sign-in. Axe checks.

### E10 — Saves and tracking

**T10.1 Add the applications table and status rules** · P0 · M · depends: T6.3

_As a developer, the rules for a user's application records live in one tested place._ An Application is the user's own record of a job, created only when they act on it. Matching never creates one (D16, ADR-007).

- Migration for `applications` (data model §4): one row per user and job.
- Pure transitions module in `lib/domain`: statuses `not_applied`, `applied`, `user_withdrew`, `company_rejected` in any order; review state `opened`, `saved`, `dismissed` with undo to `opened`.
- **AC:** New records default to `not_applied` and `opened`. `applied_at` is set when the status becomes `applied`. There are no score columns. All constraints and indexes in data model §4 exist.
- **Tests:** Table-driven unit tests over every (from, to) pair. Constraint integration tests.

**T10.2 Build the applications API** · P0 · M · depends: T10.1, T6.4

_As a user, I can create, update, list and remove my own application records through the API._ Shapes are in API spec §6.

- `GET /api/applications` with status and review-state filters and cursor pagination (newest update first).
- `PUT /api/applications/:jobId` creates the record if missing, then applies the change.
- `DELETE /api/applications/:jobId`.
- Responses include `jobClosed` from the job.
- **AC:** Only D16 values are accepted (422 otherwise). Unknown fields, such as scores, return 422. An unknown job ID returns 404. Another user's record returns 404.
- **Tests:** Route integration tests per status. Pagination stays stable when records change. Isolation tests for each method.

**T10.3 Save jobs to the account** · P0 · M · depends: T10.2

_As a signed-in user, the jobs I save are kept in my account and listed on Saved._ Guests keep the V1 browser saves; signed-in users use the API. One component handles both.

- `SaveToggle` uses the API when signed in and `localStorage` when not.
- `/saved` lists the user's applications with `review_state = saved`; Remove sets `opened`, with undo.
- Job detail and search results show the status select for signed-in users (design 02).
- **AC:** Optimistic updates roll back and announce the error when saving fails. Guests see no change from V1. Closed jobs show "Role closed".
- **Tests:** Component tests for both stores. Playwright: signed in, save → `/saved` → remove → undo.

**T10.4 Build the application tracker at /applications** · P0 · M · depends: T10.3

_As a user, I can track where I am with each job and filter by status._ Statuses and labels are in UI spec §8.

- List the user's applications that are saved or have a status other than `not_applied`.
- Filter by status; keep the filter in the URL.
- `ApplicationStatusSelect` with the labels Not applied, Applied, Withdrawn, Rejected by employer, with announced saves and undo.
- A table on wide screens and a stacked list on narrow screens.
- **AC:** Dismissed-only records are not listed. No charts or percentages (D17). Empty state follows design 04.
- **Tests:** Component tests for each state. Playwright: set Applied → filter → undo. Axe checks.

**T10.5 Show "Role closed" on saved and tracked jobs** · P1 · S · depends: T10.4, V1 T1.6

_As a user, I can see when a role I saved or tracked has closed, without losing my own status._ "Role closed" comes from `jobs.closed_at`, never from the application status (D16). Board refresh already reopens jobs that come back (V1 T1.6).

- Show "Role closed" on `/saved`, `/applications` and the job page whenever the job has `closed_at`.
- The label disappears if the job reopens.
- The status select still works on closed roles.
- **AC:** Closing or reopening a job never changes an application's status or review state.
- **Tests:** Board refresh integration tests with a fixed clock for close and reopen, checking applications are untouched. Component tests for the label.

**T10.6 Import browser saves into the account** · P0 · M · depends: T10.2, T8.3

_As a new user, I can bring the jobs I saved as a guest into my account._ Guests save jobs in the browser in V1. After sign-up we offer to import them; nothing is imported without consent.

- `POST /api/imports/saved-jobs` (API spec §6), up to 200 job IDs.
- After the first sign-in or onboarding, if `buzzscout:saved-jobs:v1` has entries, show a dialog listing them with "Import" and "Not now".
- On success, clear the local saves. "Not now" keeps them and offers the import again from `/saved`.
- **AC:** Importing twice creates one application per job. An existing status or review state is never changed. Unknown IDs are reported as ignored. More than 200 IDs returns 422. Nothing is imported without confirmation.
- **Tests:** Route integration tests: idempotency, existing status kept, ignored IDs, the cap, isolation. Playwright: guest saves → sign up → import.

### E11 — Privacy, protection and release

**T11.1 Let users delete their account** · P0 · M · depends: T6.3, T8.4

_As a user, I can delete my account and all my data myself._ Self-service deletion is decided in D34. Shared catalogue data stays.

- "Delete account" section on `/settings` using Better Auth user deletion.
- A confirmation dialog that lists what is deleted and needs a fresh session (re-enter the password or a recent Google sign-in).
- Afterwards: signed out, local drafts cleared, confirmation page.
- **AC:** Deletes Better Auth rows, the Profile, saved searches with their runs and matches, applications and activity days. Companies, boards and jobs remain. Cannot be triggered by a cross-site request. Logged without the email address.
- **Tests:** Integration test that every user-owned table is empty for that user and other users are untouched. Playwright delete flow. Dialog accessibility checks.

**T11.2 Add beta metrics** · P1 · S · depends: T6.4, T8.3, T9.2, T10.2

_As the owner, I can see whether V2 testers come back and use several searches._ No analytics tools or cookies; logs and database counts only (D35).

- `npm run metrics` (run by the owner against production, read-only) reporting: sign-ups, onboarding completions, users active on 2+ days within 7 days of sign-up, saved searches per user (active, paused, archived), runs per search per week, applications by status.
- Structured log events for sign-up, onboarding completed, search saved and application status changed (user ID only).
- Delete activity days older than 90 days.
- **AC:** Output has counts only, no personal data. Queries use indexes.
- **Tests:** Integration tests over seeded data with a fixed clock.

**T11.3 Update the privacy notice for accounts** · P0 · S · depends: T6.3

_As a user, I can read how BuzzScout uses my account data before I sign up._ The V1 notice marks the parts that arrive in V2 (doc 11). The owner fills in the controller details (D30).

- Publish the V2-marked parts of `11_Privacy_Notice_V1.md`: account data, Google sign-in, Resend, the session cookie, Profile, saved searches and runs, activity days, self-service deletion, 16+, contract as lawful basis.
- Update `/privacy` and link it from sign-up.
- **AC:** Every V2 row in the data inventory (spec 09 §2) is described. The controller details are filled in.
- **Tests:** Playwright check that sign-up links to `/privacy`.

**T11.4 Run the V2 security pass** · P0 · M · depends: all E8–E10 routes

_As the owner, I know every V2 route protects user data before the beta._ Each ticket adds its own isolation tests; this is the final audit against spec 09 §9 (V2 gate).

- Check every V2 endpoint and page: session check, ownership in the query, 404 for another user's IDs, Zod on all input, `no-store`, origin checks on changes.
- Check no emails, tokens or criteria text reach the logs.
- Check the auth rate limits are active (D38).
- **AC:** The isolation matrix (every endpoint × method × user B) passes. The V2 security gate in spec 09 is met.
- **Tests:** One consolidated isolation suite. Log-redaction unit test for emails and tokens.

**T11.5 Configure auth in production** · P0 · S · depends: slice B

_As the owner, Google sign-in, password reset and verification emails work on the live site._ Can start as soon as sign-in works (slice B) so problems with Google or email setup show up early.

- Secrets in Google Secret Manager.
- Google OAuth consent screen and redirect URI for the production domain.
- Resend domain verification (SPF, DKIM) for `EMAIL_FROM`.
- Set `BETTER_AUTH_URL` and trusted origins.
- Run migrations in the deploy pipeline before traffic moves.
- **AC:** Google sign-in, reset and verification emails work on the deployed site. Emails pass SPF and DKIM. Rollback rehearsed with the new migrations (additive only).
- **Tests:** Post-deploy smoke test: sign up, sign in, sign out with a test account, then delete it.

**T11.6 Get V2 ready for the beta** · P1 · S · depends: all P0

_As the owner, I can invite 5–10 testers to V2 with confidence._ The V2 beta question is whether users return and keep several searches (roadmap, doc 10).

- Run the QA checklist (design 04) on the new screens at every viewport.
- Keyboard and screen-reader smoke test: onboarding → sign up → second search → save → applications → delete account.
- Check costs (Resend free tier, Neon storage) and that the privacy notice is live.
- **AC:** Zero critical axe violations. Every V2 release-blocking condition in the roadmap is met.
- **Tests:** The checklist and smoke test results are recorded in the issue.

## 8. Testing summary

| Area                                         | Unit                   | Integration (Postgres)                           | E2E             |
| -------------------------------------------- | ---------------------- | ------------------------------------------------ | --------------- |
| Canonical criteria, hash, names, transitions | ✔                      | —                                                | —               |
| Better Auth flows, email sender              | ✔ sender               | ✔ flows with email mocked                        | ✔               |
| Onboarding, profile, saved searches          | ✔ draft store          | ✔ incl. transactions                             | ✔               |
| Search runs and matching                     | ✔ selection, ties      | ✔ claims, supersede, latest pointer, idempotency | ✔ history       |
| Applications, saves, import                  | ✔ transitions          | ✔ incl. idempotency                              | ✔               |
| Tenant isolation                             | —                      | ✔ every endpoint × method                        | ✔ smoke         |
| Account deletion                             | —                      | ✔ all user tables                                | ✔               |
| UI                                           | ✔ components per state | —                                                | ✔ keyboard, axe |

Resend and Google are mocked at the HTTP boundary; tests never send real email or reach production.

## 9. Security, accessibility and performance

- **Security:** Better Auth only, no home-grown password or token handling; ownership in every query; 404 for other users' data; validated `next` redirects; cookies per `09` §3; auth rate limits with hashed IPs (D38); no IPs stored by Better Auth; Google linking only into verified accounts; no emails, tokens or criteria text in logs; secrets in Secret Manager.
- **Accessibility:** WCAG 2.2 AA target; onboarding progress as text and `aria-current`; status select labelled with announced saves and undo; confirmation dialogs trap focus and restore it.
- **Performance:** authenticated pages p95 < 1 s excluding search; indexes from the data model; no N+1 queries on `/applications`.

## 10. Remaining open items

| ID  | Item                                                        | Needed by                                 |
| --- | ----------------------------------------------------------- | ----------------------------------------- |
| D23 | Whether `docs/` should be committed                         | Any time                                  |
| D28 | Brand tokens and SVG logo                                   | T6.1 (provisional tokens used until then) |
| D30 | Controller name and contact email                           | T11.3                                     |
| —   | Sending domain for `EMAIL_FROM` and Resend's transfer terms | T11.5, T11.3                              |

## 11. Risks

| Risk                                                                                        | Mitigation                                                                              |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Better Auth API or schema changes between versions                                          | Pin the version; generate schema with its CLI; integration tests over every flow        |
| Google OAuth review or redirect problems in production                                      | T11.5 early, right after slice B                                                        |
| Reset emails land in spam                                                                   | SPF and DKIM on a verified domain; plain text-first template                            |
| Onboarding draft lost across the Google redirect                                            | `localStorage` survives redirects; Playwright test of the path                          |
| Cross-user data leaks                                                                       | Ownership inside queries, isolation tests added per ticket, T11.4 audit                 |
| Run races (edit or pause during a run)                                                      | Supersede check under a row lock (D57); integration tests in T9.1                       |
| In-process runs slow down page requests                                                     | 12 s deadline, per-user run limit, results shown when ready; V3 moves runs to the queue |
| Someone registers a victim's email with a password before the victim arrives through Google | Google is never linked to an unverified password account (T6.3)                         |
| Mistyped email can't reset (verification not required, D33)                                 | Banner prompting verification; Google sign-in as fallback; revisit after beta           |

## 12. Definition of done

Same as V1 §12: acceptance criteria met; tests written first, failed for the right reason, now pass; existing tests pass; lint, format, typecheck and build pass; security and accessibility met; migrations committed and apply from empty; `CLAUDE.md` and this plan updated; only necessary changes; anything unverified reported.

**V2 is done** when every P0 and P1 task is done, the V2 definition of done in `06_Implementation_Roadmap.md` holds, T11.6 passes and the private beta has run.
