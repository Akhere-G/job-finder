# V2–V5 GitHub tickets (preview)

Generated from `docs/plans/v2-tickets.json` … `v5-tickets.json`. Issue numbers in "Blocked by" are filled in when the issues are created.

---

# V2

## [T6.1] Design the sign-up, sign-in and password reset screens

**T6.1** · P0 · Size S · Slice A · Epic: accounts-foundation

## User story

As the owner, I have approved designs for the sign-up, sign-in and password reset screens before they are built.

## Context

There are no mockups for the auth screens. They must follow the existing visual direction and copy rules (design docs 02–04).

## Scope

- Design sign-up (email and password, or Google), sign-in, forgotten password and set new password screens.
- Include the 16+ age confirmation on sign-up (D12) and a link to the privacy notice.
- Write the copy for every error: wrong password, email already used, weak password, expired link, Google sign-in cancelled.
- Show every state: empty, typing, submitting, error, success.

## Acceptance criteria

- [ ] Each screen has a layout, copy for every error and every state.
- [ ] Copy never reveals whether an email address is registered.
- [ ] The owner has approved the designs.

## Tests (write first: red → green → refactor)

- [ ] Not applicable (design ticket). The designs are reviewed against the accessibility checklist in design 04.

## Blocked by

Nothing

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T6.2] Add auth configuration and an email sender

**T6.2** · P0 · Size S · Slice A · Epic: accounts-foundation

## User story

As a developer, I can send password reset and verification emails through Resend, with configuration checked at startup.

## Context

Better Auth needs secrets and an email sender. Resend is the chosen provider (D32). All configuration goes through `lib/config`.

## Scope

- Add `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY` and `EMAIL_FROM` to `lib/config` and `.env.example`.
- Create `lib/email` that calls the Resend HTTP API with `fetch`: 10 s timeout, one retry on a 5xx or timeout, clear errors.
- Add two plain templates: password reset and email verification.

## Acceptance criteria

- [ ] Startup fails with a clear message when a value is missing.
- [ ] Emails contain only the link and fixed copy.
- [ ] Email addresses and tokens are never logged.

## Tests (write first: red → green → refactor)

- [ ] Unit tests with Resend mocked at the HTTP boundary: success, 5xx then success, timeout, 4xx (no retry).
- [ ] Config tests for missing and malformed values.

## Blocked by

- [ ] #3 (T0.3)

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T6.3] Set up Better Auth

**T6.3** · P0 · Size M · Slice A · Epic: accounts-foundation

## User story

As a user, I can create an account with email and password or Google, and reset my password.

## Context

Better Auth handles accounts, sessions and passwords so we never store credentials ourselves. Security rules are in D33, D38 and spec 09 §3.

## Scope

- Install Better Auth (pinned version) with the Drizzle adapter and UUID IDs; generate and commit its tables.
- Mount the handler at `/api/auth/[...all]`.
- Email and password sign-up with a verification email that does not block sign-in (D33). Password reset through `lib/email`.
- Google sign-in. Link Google only into an existing account whose email is verified; otherwise refuse with "sign in with your password or reset it".
- Turn off Better Auth's IP and user-agent tracking and its own rate limiter. Use the V1 rate limiter (D11, D58) on sign-in, sign-up, reset and verification (D38).
- Cookies: `Secure`, `HttpOnly`, `SameSite=Lax`. Set trusted origins. Enable user deletion (used by T11.1).

## Acceptance criteria

- [ ] Google-only users have no password.
- [ ] Google sign-in never links to an unverified password account.
- [ ] Sessions store no IP address or user agent.
- [ ] Reset links work once and expire.
- [ ] The reset request responds the same for known and unknown emails.
- [ ] Users can sign in before verifying their email.
- [ ] Only the auth client code reaches the browser bundle.

## Tests (write first: red → green → refactor)

- [ ] Integration tests against the test database with email mocked: sign up, sign in, sign out, unverified sign-in, reset (used once, reused, expired), unknown email, Google linking rules.
- [ ] Rate-limit tests on each auth endpoint.

## Blocked by

- [ ] T6.2
- [ ] #2 (T0.2)

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T6.4] Add session helpers and a cross-user test harness

**T6.4** · P0 · Size S · Slice A · Epic: accounts-foundation

## User story

As a developer, I can get the signed-in user on the server and test that users can't reach each other's data.

## Context

Every V2 route needs the current user from the session, never from the client. Each later ticket adds its own isolation tests using this harness.

## Scope

- `lib/auth/session.ts` (server-only): `getUser()` and `requireUser()`. Routes return 401; pages redirect to `/sign-in?next=…`.
- Only accept a `next` value that is a same-site relative path.
- Test helpers: create signed-in users A and B and make requests as either.
- Record one `user_activity_days` row per user per UTC day on signed-in requests (D35).

## Acceptance criteria

- [ ] `next` rejects absolute and protocol-relative URLs.
- [ ] Helpers never trust a user ID sent by the client.
- [ ] Recording activity never blocks or fails a request.

## Tests (write first: red → green → refactor)

- [ ] Unit tests for `next` validation.
- [ ] Integration tests for 401, the redirect, and one activity row per day.

## Blocked by

- [ ] T6.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T7.1] Build the sign-up and sign-in pages

**T7.1** · P0 · Size M · Slice B · Epic: sign-up-and-sign-in

## User story

As a visitor, I can create an account or sign in with email and password or Google.

## Context

Builds the screens designed in T6.1 on top of Better Auth (T6.3).

## Scope

- `/sign-up` and `/sign-in` with `AuthForm`, using the Better Auth client.
- Google button on both pages.
- 16+ confirmation checkbox on sign-up, linked privacy notice.
- After success, go to the `next` page, `/onboarding/complete` if there is an onboarding draft, or `/searches`.

## Acceptance criteria

- [ ] Errors are shown inline and announced to screen readers.
- [ ] The form keeps the typed email after an error.
- [ ] Works at 320 px and with the keyboard only.

## Tests (write first: red → green → refactor)

- [ ] Component tests for each state.
- [ ] Playwright: sign up, sign out, sign in; Google flow with a mocked provider.
- [ ] Axe checks.

## Blocked by

- [ ] T6.1
- [ ] T6.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T7.2] Build the password reset flow

**T7.2** · P0 · Size M · Slice B · Epic: sign-up-and-sign-in

## User story

As a user who forgot my password, I can reset it by email.

## Context

Uses Better Auth's reset endpoints and the email sender from T6.2.

## Scope

- "Forgot password" page that asks for an email address.
- Set-new-password page opened from the email link.
- After a reset, sign out all other sessions.

## Acceptance criteria

- [ ] The confirmation message is the same whether or not the email exists.
- [ ] An expired or used link explains how to request a new one.

## Tests (write first: red → green → refactor)

- [ ] Playwright reset flow with the email captured by a test double.
- [ ] Expired and reused link cases.

## Blocked by

- [ ] T7.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T7.3] Add signed-in navigation and protected pages

**T7.3** · P0 · Size S · Slice B · Epic: sign-up-and-sign-in

## User story

As a signed-in user, I see my account pages in the navigation, and signed-out visitors are sent to sign in.

## Context

Navigation for V2 is listed in the roadmap and UI spec §2.

## Scope

- Signed-in header: Search, Searches, Saved, Applications and an account menu (Settings, Sign out).
- Landing gains "Sign in" and "Get started" (→ `/onboarding`).
- Protected pages redirect signed-out visitors to `/sign-in?next=…`.
- After sign-in, a user with no profile and no draft is sent once to `/onboarding`.
- A session that expires mid-action shows a sign-in prompt and keeps form input where possible.

## Acceptance criteria

- [ ] Guests keep the full V1 experience.
- [ ] Navigation labels match route names (D03).

## Tests (write first: red → green → refactor)

- [ ] Component tests for both headers.
- [ ] Playwright: protected page while signed out → sign in → back to the page.

## Blocked by

- [ ] T7.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T8.1] Add the Profile and saved search tables

**T8.1** · P0 · Size M · Slice C · Epic: onboarding-and-profile

## User story

As a developer, I can store a user's career Profile and any number of saved searches, and the same criteria always give the same hash.

## Context

A Profile describes the candidate (summary, skills, years of experience). A saved search describes what they are looking for. They are separate (ADR-005). Tables: data model §4.

## Scope

- Migration for `profiles`: summary, skills, years_experience, version, timezone, onboarded_at.
- Migration for `saved_searches`: name, criteria (jsonb), criteria_hash, criteria_version, status (`active`, `paused`, `archived`), alerts_enabled. The `latest_search_run_id` column is added in T9.1.
- Pure functions in `lib/domain`: `canonicaliseCriteria()` and `defaultSavedSearchName()` (D06).
- `criteriaHash()` (SHA-256 of stable JSON) in `lib/searches`.

## Acceptance criteria

- [ ] Canonicalising lowercases, trims, removes duplicates and sorts roles and skills.
- [ ] Key order never changes the hash.
- [ ] Names are 1–80 characters after trimming.
- [ ] A user can have several active searches.
- [ ] `criteria_version` and `profiles.version` start at 1.
- [ ] All constraints in data model §4 exist.

## Tests (write first: red → green → refactor)

- [ ] Unit tests: reordered or differently cased criteria give one hash; default names and truncation.
- [ ] Integration tests that break each constraint.

## Blocked by

- [ ] T6.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T8.2] Build guest onboarding at /onboarding

**T8.2** · P0 · Size L · Slice C · Epic: onboarding-and-profile

## User story

As a guest, I can answer four questions and see matching jobs before creating an account.

## Context

Onboarding comes before sign-up (D31). The steps collect search criteria only; career fields come after sign-up in T8.3.

## Scope

- Four steps with `OnboardingSteps`: Role, Location, Salary, Must-haves. Same fields and validation as `/search`.
- Save the draft after each step in `localStorage` key `buzzscout:onboarding:v1` (versioned; discard corrupt data).
- Resume where the user left off; allow back and skipping optional fields.
- The last step offers "See jobs" (→ `/jobs?criteria`) and "Create an account to keep this" (→ `/sign-up?next=/onboarding/complete`).
- Signed-in users who already onboarded are sent to `/searches`.

## Acceptance criteria

- [ ] Step errors are announced; progress is shown as text and with `aria-current`.
- [ ] The draft holds only criteria (no name or email).
- [ ] Private browsing and storage errors don't crash the page.
- [ ] Works at 320 px.

## Tests (write first: red → green → refactor)

- [ ] Unit tests for the draft store.
- [ ] Component tests per step.
- [ ] Playwright: full flow as a guest, including a reload halfway.

## Blocked by

- [ ] T7.3
- [ ] T8.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T8.3] Finish onboarding after sign-up

**T8.3** · P0 · Size M · Slice C · Epic: onboarding-and-profile

## User story

As a new user, after signing up I confirm a few career details and immediately see the first results of my first saved search.

## Context

This turns the guest draft into a Profile, a first saved search and its first run (D31, API spec §4). The run uses the matching service from T9.1.

## Scope

- `POST /api/onboarding` takes `{ criteria, profile }` and an `Idempotency-Key` header.
- In one transaction: create the Profile, the first saved search (default name, `active`) and a pending search run (`trigger = created`), and set `onboarded_at`. Then run the search in-process.
- `/onboarding/complete` asks for career fields (summary, skills, years of experience), pre-filled from the draft, then posts.
- On success: clear the draft, then show the import step (T10.6) or `/searches/[searchId]` with the first results.
- If the user already onboarded (409), offer "Save as another search" (→ `POST /api/saved-searches`) or "Discard".

## Acceptance criteria

- [ ] A second call returns 409 and creates nothing.
- [ ] Nothing is saved or discarded without the user's choice.
- [ ] On failure the draft is kept and the user can retry.
- [ ] The Google redirect doesn't lose the draft.
- [ ] Replaying the same `Idempotency-Key` returns the original result.

## Tests (write first: red → green → refactor)

- [ ] Route integration tests: 201, 409, 422, 401, rollback, replay.
- [ ] Playwright: guest onboarding → sign up → career fields → first results; repeat onboarding → save as another search → two active searches.

## Blocked by

- [ ] T8.2
- [ ] T9.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T8.4] Add the Profile API and the Settings Profile section

**T8.4** · P1 · Size M · Slice C · Epic: onboarding-and-profile

## User story

As a user, I can view and edit my career Profile in Settings.

## Context

Editing the Profile never changes saved searches (ADR-005). In V2 the rules scorer doesn't use the Profile, so editing it doesn't rerun searches; that starts in V3.

## Scope

- `GET` and `PUT /api/profile` with `expectedVersion` (API spec §4).
- Increase `profiles.version` only when summary, skills or years of experience change.
- Minimal `/settings` page with a Profile form (D37).
- `/searches/new` pre-fills skills and years of experience from the Profile.

## Acceptance criteria

- [ ] `GET` with no profile returns 404 `PROFILE_NOT_FOUND`.
- [ ] `PUT` creates the profile if it's missing.
- [ ] A stale `expectedVersion` returns 409.
- [ ] Saved searches are never changed.

## Tests (write first: red → green → refactor)

- [ ] Route tests: 404, create on first PUT, 409 on a stale version, version rules, user B can't read or edit user A's profile.
- [ ] Component tests for the form states.

## Blocked by

- [ ] T8.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T9.1] Add search runs, job matches and the matching service

**T9.1** · P0 · Size L · Slice D · Epic: saved-searches

## User story

As a user, every time my saved search runs, BuzzScout records the criteria it used and the jobs it found.

## Context

Each run stores its own final top 10–20 results so users can see history (ADR-006). One function runs a whole search (ADR-004). In V2 it runs inside the web app; in V3 the same code runs in a Lambda, so it must not import Next.js. Concurrency rules: D57 and technical design §6.

## Scope

- Migrations for `search_runs` and `job_matches`, and the `saved_searches.latest_search_run_id` foreign key (data model §4).
- `createSearchRun(searchId, trigger, idempotencyKey)`: stores a snapshot of the criteria; the idempotency key is unique.
- `executeSearchRun(runId)` in `lib/matching`:
  1.  Claim the run with a conditional `UPDATE` and a short lease. If nothing is claimed, stop.
  2.  Refresh stale boards, filter and score with the V1 search code; keep the top 20.
  3.  In one transaction, lock the saved search. If it is no longer `active` or its `criteria_version` changed, mark the run `superseded` and save nothing.
  4.  Otherwise insert the job matches, mark the run `complete`, and move `latest_search_run_id` to this run only if it was requested later than the current latest run.

## Acceptance criteria

- [ ] Two workers running the same run at once complete it only once.
- [ ] Pausing or editing a search during a run leaves the run `superseded` with no matches.
- [ ] A completed run always has its matches.
- [ ] The latest run pointer never moves to an older run.
- [ ] Reusing an idempotency key returns the existing run.
- [ ] Matching never writes to `applications`.

## Tests (write first: red → green → refactor)

- [ ] Integration tests with a fixed clock for each criterion, including concurrent claims and runs finishing out of order.
- [ ] Unit tests for top-N selection and tie-breaking.

## Blocked by

- [ ] T8.1
- [ ] #13 (T2.3)
- [ ] #14 (T2.4)

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T9.2] Build the saved searches and runs API

**T9.2** · P0 · Size M · Slice D · Epic: saved-searches

## User story

As a user, I can create, edit, pause, archive, delete and run my saved searches, and read their past runs.

## Context

Routes and shapes are in API spec §2, §4 and §5. A criteria change creates a new run in the same transaction (D42).

## Scope

- `GET` and `POST /api/saved-searches`: list (active first) and create. Creating a search also creates and runs its first search run.
- `GET`, `PATCH`, `DELETE /api/saved-searches/:searchId`. `PATCH` can change the name, the criteria (with `expectedCriteriaVersion`), the status, or both.
- A criteria change increases `criteria_version` and creates a `criteria_changed` run in the same transaction. Resuming a paused search creates a run.
- `POST …/runs` (run now): needs an `Idempotency-Key` header and is rate limited per user.
- `GET …/runs` (history, cursor pagination) and `GET …/runs/:runId` (ranked results, with the user's saved or applied state for each job).

## Acceptance criteria

- [ ] Criteria are checked with the shared schema; names follow D06.
- [ ] Creating a search never changes another search.
- [ ] Renaming or pausing doesn't change `criteriaVersion`.
- [ ] A stale `expectedCriteriaVersion` returns 409.
- [ ] Running a paused search returns 409 `SEARCH_NOT_ACTIVE`.
- [ ] User B gets 404 for every one of user A's searches and runs.

## Tests (write first: red → green → refactor)

- [ ] Route integration tests per status: 200, 201, 401, 404, 409, 413, 422, 429.
- [ ] Isolation tests for every method.
- [ ] Replay of the same key, and reuse of a key with a different body.

## Blocked by

- [ ] T9.1
- [ ] T6.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T9.3] Build the saved search pages with results and history

**T9.3** · P0 · Size L · Slice D · Epic: saved-searches

## User story

As a user, I can manage my saved searches and see each one's latest results and past runs.

## Context

Uses the Preferences mockup for the editor (design 02 §08). Previous results stay visible while a new run is working.

## Scope

- `/searches`: a card per search with name, criteria summary, status, last run time and result count, and the actions Run now, Edit, Pause or Resume, Archive. Archived searches sit in a collapsed section.
- `/searches/new` and the editor at `/searches/[searchId]`.
- `/searches/[searchId]` shows the latest results (job cards with reasons, missing information, save toggle and application status) and a list of past runs.
- Opening a past run shows its stored results and the criteria it used.
- "Save this search" on `/jobs`: signed in → create the search and open it; guest → `/sign-in?next=` with the criteria in the URL.

## Acceptance criteria

- [ ] Running and editing show a pending state and announce when results are ready.
- [ ] Superseded and failed runs are labelled and never shown as results.
- [ ] Older results stay visible, with their date, while a new run is in progress.
- [ ] Empty, no-results and partial-coverage states follow design 04.
- [ ] Delete asks for confirmation; Archive is the default action.

## Tests (write first: red → green → refactor)

- [ ] Component tests for each state.
- [ ] Playwright: create → run → edit criteria → history shows both runs → pause → archive; guest "Save this search" through sign-in.
- [ ] Axe checks.

## Blocked by

- [ ] T9.2
- [ ] T7.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T10.1] Add the applications table and status rules

**T10.1** · P0 · Size M · Slice E · Epic: saves-and-tracking

## User story

As a developer, the rules for a user's application records live in one tested place.

## Context

An Application is the user's own record of a job, created only when they act on it. Matching never creates one (D16, ADR-007).

## Scope

- Migration for `applications` (data model §4): one row per user and job.
- Pure transitions module in `lib/domain`: statuses `not_applied`, `applied`, `user_withdrew`, `company_rejected` in any order; review state `opened`, `saved`, `dismissed` with undo to `opened`.

## Acceptance criteria

- [ ] New records default to `not_applied` and `opened`.
- [ ] `applied_at` is set when the status becomes `applied`.
- [ ] There are no score columns.
- [ ] All constraints and indexes in data model §4 exist.

## Tests (write first: red → green → refactor)

- [ ] Table-driven unit tests over every (from, to) pair.
- [ ] Constraint integration tests.

## Blocked by

- [ ] T6.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T10.2] Build the applications API

**T10.2** · P0 · Size M · Slice E · Epic: saves-and-tracking

## User story

As a user, I can create, update, list and remove my own application records through the API.

## Context

Shapes are in API spec §6.

## Scope

- `GET /api/applications` with status and review-state filters and cursor pagination (newest update first).
- `PUT /api/applications/:jobId` creates the record if missing, then applies the change.
- `DELETE /api/applications/:jobId`.
- Responses include `jobClosed` from the job.

## Acceptance criteria

- [ ] Only D16 values are accepted (422 otherwise).
- [ ] Unknown fields, such as scores, return 422.
- [ ] An unknown job ID returns 404.
- [ ] Another user's record returns 404.

## Tests (write first: red → green → refactor)

- [ ] Route integration tests per status.
- [ ] Pagination stays stable when records change.
- [ ] Isolation tests for each method.

## Blocked by

- [ ] T10.1
- [ ] T6.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T10.3] Save jobs to the account

**T10.3** · P0 · Size M · Slice E · Epic: saves-and-tracking

## User story

As a signed-in user, the jobs I save are kept in my account and listed on Saved.

## Context

Guests keep the V1 browser saves; signed-in users use the API. One component handles both.

## Scope

- `SaveToggle` uses the API when signed in and `localStorage` when not.
- `/saved` lists the user's applications with `review_state = saved`; Remove sets `opened`, with undo.
- Job detail and search results show the status select for signed-in users (design 02).

## Acceptance criteria

- [ ] Optimistic updates roll back and announce the error when saving fails.
- [ ] Guests see no change from V1.
- [ ] Closed jobs show "Role closed".

## Tests (write first: red → green → refactor)

- [ ] Component tests for both stores.
- [ ] Playwright: signed in, save → `/saved` → remove → undo.

## Blocked by

- [ ] T10.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T10.4] Build the application tracker at /applications

**T10.4** · P0 · Size M · Slice E · Epic: saves-and-tracking

## User story

As a user, I can track where I am with each job and filter by status.

## Context

Statuses and labels are in UI spec §8.

## Scope

- List the user's applications that are saved or have a status other than `not_applied`.
- Filter by status; keep the filter in the URL.
- `ApplicationStatusSelect` with the labels Not applied, Applied, Withdrawn, Rejected by employer, with announced saves and undo.
- A table on wide screens and a stacked list on narrow screens.

## Acceptance criteria

- [ ] Dismissed-only records are not listed.
- [ ] No charts or percentages (D17).
- [ ] Empty state follows design 04.

## Tests (write first: red → green → refactor)

- [ ] Component tests for each state.
- [ ] Playwright: set Applied → filter → undo.
- [ ] Axe checks.

## Blocked by

- [ ] T10.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T10.5] Show "Role closed" on saved and tracked jobs

**T10.5** · P1 · Size S · Slice E · Epic: saves-and-tracking

## User story

As a user, I can see when a role I saved or tracked has closed, without losing my own status.

## Context

"Role closed" comes from `jobs.closed_at`, never from the application status (D16). Board refresh already reopens jobs that come back (V1 T1.6).

## Scope

- Show "Role closed" on `/saved`, `/applications` and the job page whenever the job has `closed_at`.
- The label disappears if the job reopens.
- The status select still works on closed roles.

## Acceptance criteria

- [ ] Closing or reopening a job never changes an application's status or review state.

## Tests (write first: red → green → refactor)

- [ ] Board refresh integration tests with a fixed clock for close and reopen, checking applications are untouched.
- [ ] Component tests for the label.

## Blocked by

- [ ] T10.4
- [ ] #10 (T1.6)

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T10.6] Import browser saves into the account

**T10.6** · P0 · Size M · Slice E · Epic: saves-and-tracking

## User story

As a new user, I can bring the jobs I saved as a guest into my account.

## Context

Guests save jobs in the browser in V1. After sign-up we offer to import them; nothing is imported without consent.

## Scope

- `POST /api/imports/saved-jobs` (API spec §6), up to 200 job IDs.
- After the first sign-in or onboarding, if `buzzscout:saved-jobs:v1` has entries, show a dialog listing them with "Import" and "Not now".
- On success, clear the local saves. "Not now" keeps them and offers the import again from `/saved`.

## Acceptance criteria

- [ ] Importing twice creates one application per job.
- [ ] An existing status or review state is never changed.
- [ ] Unknown IDs are reported as ignored.
- [ ] More than 200 IDs returns 422.
- [ ] Nothing is imported without confirmation.

## Tests (write first: red → green → refactor)

- [ ] Route integration tests: idempotency, existing status kept, ignored IDs, the cap, isolation.
- [ ] Playwright: guest saves → sign up → import.

## Blocked by

- [ ] T10.2
- [ ] T8.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T11.1] Let users delete their account

**T11.1** · P0 · Size M · Slice F · Epic: privacy-and-release

## User story

As a user, I can delete my account and all my data myself.

## Context

Self-service deletion is decided in D34. Shared catalogue data stays.

## Scope

- "Delete account" section on `/settings` using Better Auth user deletion.
- A confirmation dialog that lists what is deleted and needs a fresh session (re-enter the password or a recent Google sign-in).
- Afterwards: signed out, local drafts cleared, confirmation page.

## Acceptance criteria

- [ ] Deletes Better Auth rows, the Profile, saved searches with their runs and matches, applications and activity days.
- [ ] Companies, boards and jobs remain.
- [ ] Cannot be triggered by a cross-site request.
- [ ] Logged without the email address.

## Tests (write first: red → green → refactor)

- [ ] Integration test that every user-owned table is empty for that user and other users are untouched.
- [ ] Playwright delete flow.
- [ ] Dialog accessibility checks.

## Blocked by

- [ ] T6.3
- [ ] T8.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T11.2] Add beta metrics

**T11.2** · P1 · Size S · Slice F · Epic: privacy-and-release

## User story

As the owner, I can see whether V2 testers come back and use several searches.

## Context

No analytics tools or cookies; logs and database counts only (D35).

## Scope

- `npm run metrics` (run by the owner against production, read-only) reporting: sign-ups, onboarding completions, users active on 2+ days within 7 days of sign-up, saved searches per user (active, paused, archived), runs per search per week, applications by status.
- Structured log events for sign-up, onboarding completed, search saved and application status changed (user ID only).
- Delete activity days older than 90 days.

## Acceptance criteria

- [ ] Output has counts only, no personal data.
- [ ] Queries use indexes.

## Tests (write first: red → green → refactor)

- [ ] Integration tests over seeded data with a fixed clock.

## Blocked by

- [ ] T6.4
- [ ] T8.3
- [ ] T9.2
- [ ] T10.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T11.3] Update the privacy notice for accounts

**T11.3** · P0 · Size S · Slice F · Epic: privacy-and-release

## User story

As a user, I can read how BuzzScout uses my account data before I sign up.

## Context

The V1 notice marks the parts that arrive in V2 (doc 11). The owner fills in the controller details (D30).

## Scope

- Publish the V2-marked parts of `11_Privacy_Notice_V1.md`: account data, Google sign-in, Resend, the session cookie, Profile, saved searches and runs, activity days, self-service deletion, 16+, contract as lawful basis.
- Update `/privacy` and link it from sign-up.

## Acceptance criteria

- [ ] Every V2 row in the data inventory (spec 09 §2) is described.
- [ ] The controller details are filled in.

## Tests (write first: red → green → refactor)

- [ ] Playwright check that sign-up links to `/privacy`.

## Blocked by

- [ ] T6.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T11.4] Run the V2 security pass

**T11.4** · P0 · Size M · Slice F · Epic: privacy-and-release

## User story

As the owner, I know every V2 route protects user data before the beta.

## Context

Each ticket adds its own isolation tests; this is the final audit against spec 09 §9 (V2 gate).

## Scope

- Check every V2 endpoint and page: session check, ownership in the query, 404 for another user's IDs, Zod on all input, `no-store`, origin checks on changes.
- Check no emails, tokens or criteria text reach the logs.
- Check the auth rate limits are active (D38).

## Acceptance criteria

- [ ] The isolation matrix (every endpoint × method × user B) passes.
- [ ] The V2 security gate in spec 09 is met.

## Tests (write first: red → green → refactor)

- [ ] One consolidated isolation suite.
- [ ] Log-redaction unit test for emails and tokens.

## Blocked by

- [ ] all E8–E10 routes

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T11.5] Configure auth in production

**T11.5** · P0 · Size S · Slice F · Epic: privacy-and-release

## User story

As the owner, Google sign-in, password reset and verification emails work on the live site.

## Context

Can start as soon as sign-in works (slice B) so problems with Google or email setup show up early.

## Scope

- Secrets in Google Secret Manager.
- Google OAuth consent screen and redirect URI for the production domain.
- Resend domain verification (SPF, DKIM) for `EMAIL_FROM`.
- Set `BETTER_AUTH_URL` and trusted origins.
- Run migrations in the deploy pipeline before traffic moves.

## Acceptance criteria

- [ ] Google sign-in, reset and verification emails work on the deployed site.
- [ ] Emails pass SPF and DKIM.
- [ ] Rollback rehearsed with the new migrations (additive only).

## Tests (write first: red → green → refactor)

- [ ] Post-deploy smoke test: sign up, sign in, sign out with a test account, then delete it.

## Blocked by

- [ ] slice B

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

## [T11.6] Get V2 ready for the beta

**T11.6** · P1 · Size S · Slice F · Epic: privacy-and-release

## User story

As the owner, I can invite 5–10 testers to V2 with confidence.

## Context

The V2 beta question is whether users return and keep several searches (roadmap, doc 10).

## Scope

- Run the QA checklist (design 04) on the new screens at every viewport.
- Keyboard and screen-reader smoke test: onboarding → sign up → second search → save → applications → delete account.
- Check costs (Resend free tier, Neon storage) and that the privacy notice is live.

## Acceptance criteria

- [ ] Zero critical axe violations.
- [ ] Every V2 release-blocking condition in the roadmap is met.

## Tests (write first: red → green → refactor)

- [ ] The checklist and smoke test results are recorded in the issue.

## Blocked by

- [ ] all P0

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/plans/v2-sprint-plan.md` §7 and the decision register `docs/implementation/README.md`.

---

# V3

## [T12.1] Choose the embedding model

**T12.1** · P0 · Size S · Slice A · Epic: embeddings

## User story

As the owner, I know which embedding model BuzzScout uses, where it runs and what it costs, before any vector code is written.

## Context

V3 adds semantic matching with embeddings (ADR-003). D09 proposes Amazon Titan Text Embeddings V2 (1024 dimensions) on Bedrock but is still open. The vector column size depends on this choice.

## Scope

- Compare at least two options on: cost per 1,000 jobs, dimensions, region (UK or EU), data retention terms and quality on 20 sample UK jobs.
- Record the choice in the decision register (close D09).
- Note any privacy notice changes needed (D08).

## Acceptance criteria

- [ ] D09 is decided and recorded with model ID, dimensions, region and estimated monthly cost at 100 and 1,000 users.
- [ ] The provider's terms allow our use.

## Tests (write first: red → green → refactor)

- [ ] A short comparison script or notebook result attached to the issue.

## Blocked by

- [ ] V2 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T12.2] Enable pgvector and add embedding columns

**T12.2** · P0 · Size M · Slice A · Epic: embeddings

## User story

As a developer, the database can store job, Profile and search embeddings.

## Context

Columns and the rule for a valid embedding are in data model §6. Embeddings sit on the existing tables; no separate tables yet.

## Scope

- Switch the local and CI Postgres 17 image to one with pgvector.
- Migration: enable the `vector` extension; add `embedding_input_hash`, `embedding vector(N)`, `embedded_input_hash`, `embedding_model`, `embedded_at` to `jobs`, `profiles` and `saved_searches`.
- Backfill `jobs.embedding_input_hash` for existing jobs.

## Acceptance criteria

- [ ] Migrations apply from empty and from the V2 schema.
- [ ] No approximate (HNSW) index yet.

## Tests (write first: red → green → refactor)

- [ ] Migration tests from empty and from V2.
- [ ] Integration test for an exact cosine similarity query.

## Blocked by

- [ ] T12.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T12.3] Build the embedding adapter and input hashes

**T12.3** · P0 · Size M · Slice A · Epic: embeddings

## User story

As a developer, I can turn job, Profile and search text into embeddings through one adapter.

## Context

All provider calls go through one module so the model can be swapped later. The input hash decides when something must be re-embedded (D43).

## Scope

- `lib/embeddings`: an adapter with `embed(texts[])`, 10 s timeout, 2 retries on throttling or 5xx, clear errors.
- Functions that build the embedding text for a job (title, location, description), a Profile (summary, skills, years) and a saved search (roles, skills, seniority), and hash it.
- Remove names, emails and phone numbers from Profile text before sending (D08).
- Board refresh sets `jobs.embedding_input_hash` on every upsert.

## Acceptance criteria

- [ ] The same input always gives the same hash.
- [ ] A salary-only change doesn't change the job's embedding hash.
- [ ] No personal contact details are sent to the provider.

## Tests (write first: red → green → refactor)

- [ ] Unit tests for text building, hashing and contact-detail removal.
- [ ] Contract tests with the provider mocked at the HTTP boundary: success, throttling, timeout.

## Blocked by

- [ ] T12.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T12.4] Embed jobs in batches with safe writes

**T12.4** · P0 · Size M · Slice A · Epic: embeddings

## User story

As the system, I embed only new or changed jobs, in batches, and never overwrite a newer embedding with an older one.

## Context

The database decides what needs embedding; there are no per-job events (ADR-003).

## Scope

- `listJobsNeedingEmbeddings(limit)`: open jobs with no embedding, a changed `embedding_input_hash` or an outdated model.
- `embedJobBatch(jobIds)`: load the texts, call the adapter, then `UPDATE … WHERE embedding_input_hash = <hash we embedded>` for each job.
- A daily maximum number of jobs, from configuration.

## Acceptance criteria

- [ ] Unchanged jobs are never re-embedded.
- [ ] If a job changes while its batch is running, the old result is not saved.
- [ ] A failed batch saves nothing and those jobs are picked up next time.
- [ ] Only valid embeddings (matching hash and current model) are used in queries.

## Tests (write first: red → green → refactor)

- [ ] Integration tests: change a job during a batch, change the model, batch failure, closed jobs skipped.

## Blocked by

- [ ] T12.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T12.5] Create Profile and search embeddings when matching

**T12.5** · P0 · Size S · Slice A · Epic: embeddings

## User story

As a user, my Profile and saved search are embedded automatically when they change.

## Context

These embeddings are small and per user, so the matching service creates them just before it needs them (ADR-003).

## Scope

- In `executeSearchRun`, before finding candidates: create or refresh the Profile and saved search embeddings if they are missing or stale.
- Use the same conditional write as jobs.
- If embedding fails, continue with rules-only scoring and record it.

## Acceptance criteria

- [ ] A run never fails just because embedding failed.
- [ ] Unchanged Profiles and searches are not re-embedded.

## Tests (write first: red → green → refactor)

- [ ] Integration tests with the adapter mocked: missing, stale, unchanged, provider failure.

## Blocked by

- [ ] T12.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T12.6] Add hybrid ranking

**T12.6** · P0 · Size L · Slice A · Epic: embeddings

## User story

As a user, I get matches that understand similar job titles and my background, not just exact keywords.

## Context

Hybrid ranking combines the V1 rules scorer with vector similarity (ADR-009, technical design §8).

## Scope

- Candidate query: SQL hard filters, then up to 80 jobs by cosine similarity to the search embedding, plus up to 20 jobs without a valid embedding whose title matches a target role (limits in configuration).
- Score: rules factors plus Profile similarity and search similarity, with weights in configuration and a `scoring_version`.
- If a similarity score is missing, spread its weight over the other factors.
- Store `scoring_method = hybrid` and a `score_breakdown` on each match; reasons stay in plain language.

## Acceptance criteria

- [ ] Results are deterministic for the same data and configuration.
- [ ] Jobs without embeddings can still be found.
- [ ] No percentages are shown (D17).

## Tests (write first: red → green → refactor)

- [ ] Unit tests for weighting and missing components.
- [ ] Integration tests for the candidate query with seeded embeddings.

## Blocked by

- [ ] T12.5

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T12.7] Build the ranking evaluation set

**T12.7** · P1 · Size M · Slice A · Epic: embeddings

## User story

As the owner, I can measure whether hybrid ranking is better than rules before the V3 beta.

## Context

Weights are guesses until measured (ADR-009). This set is reused in V4 and V5.

## Scope

- Label at least 20 realistic UK searches with relevant and irrelevant jobs from the catalogue.
- A script that runs rules and hybrid ranking on the set and reports precision@10, nDCG@10, recall, latency and cost.
- Write the results into the issue and the roadmap.

## Acceptance criteria

- [ ] Hybrid is at least as good as rules on the set, or the weights are changed until it is.

## Tests (write first: red → green → refactor)

- [ ] The evaluation script runs in CI against fixtures (without the real provider).

## Blocked by

- [ ] T12.6

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T13.1] Set up Terraform and the AWS account

**T13.1** · P0 · Size M · Slice B · Epic: aws-foundation

## User story

As the owner, AWS resources are created from code with no long-lived keys.

## Context

V3 is the first version that uses AWS (D01, D19). Region `eu-west-2`.

## Scope

- `infrastructure/terraform/` with a remote state bucket and lock.
- GitHub OIDC role for CI (plan on PRs, apply on `main`).
- AWS Budgets alerts at £10 and £15.
- A naming and tagging convention for all resources.

## Acceptance criteria

- [ ] `terraform plan` runs in CI on every PR.
- [ ] No AWS access keys are stored anywhere.

## Tests (write first: red → green → refactor)

- [ ] `terraform fmt` and `validate` in CI.

## Blocked by

- [ ] V2 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T13.2] Package and deploy Lambda workers

**T13.2** · P0 · Size M · Slice B · Epic: aws-foundation

## User story

As a developer, the worker code is built and deployed to Lambda by CI.

## Context

Lambda handlers are thin wrappers around `lib/` services (D22). Node.js 24 (D27).

## Scope

- `workers/` folder with one handler per worker; a bundling step that builds each into a small package.
- Terraform for the Lambda functions, their IAM roles (least privilege) and log groups.
- Secrets from SSM Parameter Store, loaded through `lib/config`.
- Lambdas use the pooled Neon connection string.

## Acceptance criteria

- [ ] CI deploys the workers on merge to `main`.
- [ ] Each Lambda can only read its own secrets and write its own logs.

## Tests (write first: red → green → refactor)

- [ ] Handler unit tests with fake inputs.
- [ ] A deployed smoke invocation in staging.

## Blocked by

- [ ] T13.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T13.3] Add logs, metrics and alarms

**T13.3** · P1 · Size S · Slice B · Epic: aws-foundation

## User story

As the owner, I can see what the pipeline did and get alerted when it fails.

## Context

Logs never contain personal data (spec 09 §6).

## Scope

- Structured JSON logs with the run date, execution ID, board ID or search run ID.
- CloudWatch dashboard: board refresh results, embedding backlog, runs per status, digest outcomes, DLQ depth.
- Alarms: failed workflow execution, DLQ not empty, major provider outage, history budget at 70%.

## Acceptance criteria

- [ ] Every alarm has a short runbook link (spec 08).

## Tests (write first: red → green → refactor)

- [ ] Log-redaction unit test.

## Blocked by

- [ ] T13.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T14.1] Wrap board refresh in an ingestion Lambda

**T14.1** · P0 · Size S · Slice C · Epic: daily-workflow

## User story

As the system, I can refresh one board from the daily workflow.

## Context

The same board refresh code as V1 (`lib/jobs`), called once per board (ADR-001).

## Scope

- Handler takes `{ boardId, runDate }` and calls the board refresh service.
- Skip boards that already succeeded for this London date.
- Return `{ boardId, outcome, jobsUpserted, jobsClosed }`.

## Acceptance criteria

- [ ] Running the same board twice on one date fetches it once.

## Tests (write first: red → green → refactor)

- [ ] Handler tests with the provider mocked.

## Blocked by

- [ ] T13.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T14.2] Add the embedding Lambdas

**T14.2** · P0 · Size S · Slice C · Epic: daily-workflow

## User story

As the system, the daily workflow can list and embed jobs that need it.

## Context

Wraps the batch functions from T12.4.

## Scope

- `listEmbeddingBatches` handler: returns batches of up to 50 job IDs, up to the daily maximum.
- `embedJobs` handler: takes `{ jobIds }` and calls `embedJobBatch`.

## Acceptance criteria

- [ ] Payloads contain IDs only.

## Tests (write first: red → green → refactor)

- [ ] Handler tests with the adapter mocked.

## Blocked by

- [ ] T12.4
- [ ] T13.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T14.3] Add the matching Lambda

**T14.3** · P0 · Size S · Slice C · Epic: daily-workflow

## User story

As the system, the daily workflow can run one saved search.

## Context

Wraps `executeSearchRun` from V2 (ADR-004). The same Lambda also serves on-demand runs (T15.1).

## Scope

- Scheduled entry: takes `{ savedSearchId, runDate }`, creates or reuses the run with key `scheduled:{savedSearchId}:{runDate}`, executes it.
- Returns `{ searchRunId, status, notificationEligible }`.
- Reserved concurrency so database connections stay within budget.

## Acceptance criteria

- [ ] Running the same item twice gives one run.

## Tests (write first: red → green → refactor)

- [ ] Handler tests with a test database.

## Blocked by

- [ ] T13.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T14.4] Build the daily Step Functions workflow

**T14.4** · P0 · Size L · Slice C · Epic: daily-workflow

## User story

As the system, every morning I refresh boards, embed new jobs and run every active saved search, in order.

## Context

Step Functions Standard runs the stages so we don't write our own coordination (ADR-002). Stage rules and limits are in technical design §7.

## Scope

- States: prepare → ingest (one Map per provider, max 4 each) → evaluate ingestion → embed (Map over batches, max 2) → match (Map, one saved search per item, max 10) → reconcile digests → summarise.
- `Retry` with backoff and jitter and `Catch` on every task, so one failure doesn't stop the stage.
- Major outage rule: if at least half the boards or a whole provider fail, flag it, alarm and continue with the last good data.
- The prepare step marks pending on-demand runs older than 1 hour as failed.
- Terraform for the state machine and its IAM role.

## Acceptance criteria

- [ ] One board, batch or search failing doesn't stop the others.
- [ ] Payloads contain IDs only.
- [ ] The workflow fits the 25,000-event history limit for the expected beta volume.

## Tests (write first: red → green → refactor)

- [ ] ASL validation in CI.
- [ ] Staging runs with forced failures: one board, one provider, half the boards, the embedding provider, one search.

## Blocked by

- [ ] T14.1
- [ ] T14.2
- [ ] T14.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T14.5] Schedule the workflow at 05:00 London time

**T14.5** · P0 · Size S · Slice C · Epic: daily-workflow

## User story

As the system, the workflow starts once every morning, even on clock-change days.

## Context

EventBridge Scheduler supports time zones. A starter Lambda names the execution after the London date, so a repeated trigger can't start a second run.

## Scope

- EventBridge Scheduler with `cron(0 5 * * ? *)` in `Europe/London`.
- Starter Lambda: work out the London date from the scheduled time and start `daily-YYYY-MM-DD`.
- Treat "execution already exists" as success.

## Acceptance criteria

- [ ] A repeated trigger starts no second execution.
- [ ] Both clock-change days produce exactly one run.

## Tests (write first: red → green → refactor)

- [ ] Unit tests for the date calculation around both clock changes.
- [ ] Staging test with a repeated trigger.

## Blocked by

- [ ] T14.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T14.6] Stop web requests from fetching boards

**T14.6** · P0 · Size S · Slice C · Epic: daily-workflow

## User story

As a user, searches are fast because boards are already fresh every morning.

## Context

From V3 only the daily workflow contacts providers (D15).

## Scope

- Remove the stale-board refresh from `POST /api/search` and from in-process runs.
- `boardsFetchedNow` is always 0; freshness labels stay.
- Keep a manual "refresh one board" script for operators.

## Acceptance criteria

- [ ] No user request calls a provider.

## Tests (write first: red → green → refactor)

- [ ] Route tests assert no provider calls.

## Blocked by

- [ ] T14.5

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T15.1] Add the on-demand run queue

**T15.1** · P0 · Size M · Slice D · Epic: on-demand-runs

## User story

As the system, runs requested by users are processed by the matching Lambda.

## Context

SQS is used only where a queue fits: on-demand runs and digests (ADR-002).

## Scope

- `search-run-requests` SQS queue with a DLQ (5 receives) and encryption.
- Event source mapping to the matching Lambda with a maximum concurrency.
- Handler: takes `{ schemaVersion, searchRunId }`, calls `executeSearchRun`, reports failed messages individually.

## Acceptance criteria

- [ ] Duplicate messages are harmless.
- [ ] Failed messages reach the DLQ and raise an alarm.

## Tests (write first: red → green → refactor)

- [ ] Handler tests: duplicate message, unknown run, superseded run, batch with one failure.

## Blocked by

- [ ] T14.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T15.2] Send run requests from the web app to SQS

**T15.2** · P0 · Size M · Slice D · Epic: on-demand-runs

## User story

As a user, "Run now", new searches and criteria edits start a run without making me wait for it.

## Context

Moves on-demand runs out of the web request. The web app gets AWS access through federated identity, not keys (D01).

## Scope

- Cloud Run service account trusted by an AWS role that can only `sqs:SendMessage` to `search-run-requests`.
- After creating a run, send `{ searchRunId }` and return `202` with `dispatchStatus` `sent` or `pending` (API spec §5).
- A retry with the same `Idempotency-Key` re-sends the same run.
- UI: show a pending state and poll the run until it finishes.

## Acceptance criteria

- [ ] No long-lived AWS keys.
- [ ] If the send fails, the user sees a retry option and the run isn't lost.

## Tests (write first: red → green → refactor)

- [ ] Route tests with SQS mocked: sent, send failure, retry.
- [ ] Playwright: run now → pending → results.

## Blocked by

- [ ] T15.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T15.3] Rerun searches after Profile changes

**T15.3** · P1 · Size S · Slice D · Epic: on-demand-runs

## User story

As a user, when I update my Profile, my active searches are refreshed to reflect it.

## Context

From V3 the Profile affects ranking through its embedding, so a Profile change needs new runs (ADR-005).

## Scope

- When `profiles.version` increases, create one `profile_changed` run per active search in the same transaction and send them to the queue.
- Return the run IDs from `PUT /api/profile`.

## Acceptance criteria

- [ ] Paused and archived searches are not rerun.

## Tests (write first: red → green → refactor)

- [ ] Route tests with SQS mocked.

## Blocked by

- [ ] T15.2
- [ ] T12.6

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T16.1] Add the notification tables

**T16.1** · P0 · Size S · Slice E · Epic: email-digests

## User story

As a developer, I can store digests, the jobs in them and each delivery attempt.

## Context

Tables are in data model §6. One digest per search per London day.

## Scope

- Migrations for `notifications`, `notification_jobs` and `notification_deliveries`.
- Add `users.email_digests_enabled` (default off).

## Acceptance criteria

- [ ] Unique (`saved_search_id`, `digest_date`) and (`notification_id`, `channel`).

## Tests (write first: red → green → refactor)

- [ ] Constraint integration tests.

## Blocked by

- [ ] T13.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T16.2] Pick the new jobs for a digest

**T16.2** · P0 · Size M · Slice E · Epic: email-digests

## User story

As a user, my digest contains only jobs I haven't been told about before.

## Context

Rules are in technical design §9 and ADR-010.

## Scope

- Pure function plus query: the run's matches that are still open, not dismissed or applied to, and not in an earlier digest for the same search.
- Check eligibility: the search is active with alerts on, the run is still the latest, the user has digests on and a verified email, and the London date hasn't passed.

## Acceptance criteria

- [ ] No new jobs means no digest.
- [ ] A job is never sent twice for the same search.

## Tests (write first: red → green → refactor)

- [ ] Unit tests for each exclusion.
- [ ] Integration test across two days of runs.

## Blocked by

- [ ] T16.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T16.3] Build the notification worker and send emails

**T16.3** · P0 · Size M · Slice E · Epic: email-digests

## User story

As a user, I receive my digest email once, even if something retries.

## Context

Delivery uses its own queue so email failures never affect search results (ADR-010).

## Scope

- `notifications` SQS queue with a DLQ (5 receives).
- Notification Lambda: check eligibility, then in one transaction create the notification, its jobs and a `pending` delivery.
- Send through Resend with the delivery ID as the idempotency key, then mark it `sent` or `failed`. Ineligible deliveries become `suppressed`.
- Confirm that Resend supports idempotency keys before enabling (D32).

## Acceptance criteria

- [ ] A message delivered twice sends one email.
- [ ] An email failure is retried and, after 5 tries, goes to the DLQ with an alarm.

## Tests (write first: red → green → refactor)

- [ ] Handler tests: duplicate message, opt-out between queue and send, provider timeout after acceptance, provider error.

## Blocked by

- [ ] T16.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T16.4] Publish digests from the workflow

**T16.4** · P0 · Size S · Slice E · Epic: email-digests

## User story

As the system, every eligible daily run leads to exactly one digest message.

## Context

If publishing fails, the completed results must not be lost (technical design §7, stage C).

## Scope

- In each match Map item: if `notificationEligible`, send `{ searchRunId }` to the `notifications` queue.
- A `ReconcileNotifications` step after matching re-sends any eligible run of the day that has no notification yet.

## Acceptance criteria

- [ ] A failed publish is recovered by the reconcile step.

## Tests (write first: red → green → refactor)

- [ ] Staging test with a forced publish failure.

## Blocked by

- [ ] T16.3
- [ ] T14.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T16.5] Add digest settings, unsubscribe and the email template

**T16.5** · P0 · Size M · Slice E · Epic: email-digests

## User story

As a user, I choose which searches email me and can stop them with one click.

## Context

Digests are opt-in at account level and per search, and need a verified email (D33, D54).

## Scope

- Settings: account-wide "Email digests" switch (needs a verified email).
- Per-search "Email alerts" switch on the search page.
- Signed one-click unsubscribe link in every email (`GET /api/unsubscribe`).
- Plain, accessible email template: search name, new job titles and employers, links to BuzzScout. No salary guesses or scores.

## Acceptance criteria

- [ ] Unsubscribe works without signing in and turns off only that search.
- [ ] Switches show "on" only after the server confirms.

## Tests (write first: red → green → refactor)

- [ ] Route tests for settings and unsubscribe tokens.
- [ ] Template snapshot test.
- [ ] Playwright: turn alerts on and off.

## Blocked by

- [ ] T16.3

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T16.6] Build the Signals and Notifications pages

**T16.6** · P1 · Size M · Slice E · Epic: email-digests

## User story

As a user, I can see today's matches across my searches and my past digests in the app.

## Context

UI spec §9 and design 02 §10.

## Scope

- `/signals`: the latest results of every active search, without dismissed or closed jobs, with a "New" label until opened (`seen_at`).
- `/notifications`: digest history; mark as read.
- Empty, all-caught-up and failed-run states.

## Acceptance criteria

- [ ] "All caught up" only appears when there were matches and all were opened.

## Tests (write first: red → green → refactor)

- [ ] Component tests per state.
- [ ] Playwright: open a match → it's no longer new.
- [ ] Axe checks.

## Blocked by

- [ ] T16.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T17.1] Update the privacy notice for V3

**T17.1** · P0 · Size S · Slice F · Epic: v3-release

## User story

As a user, I can read how my data is used for matching and emails before V3 launches.

## Context

The V3-marked parts of doc 11 cover AWS, the embedding provider and email digests (D08, D30).

## Scope

- Publish the V3 parts of the notice: AWS processing, the embedding provider and what text it receives, email digests and consent.

## Acceptance criteria

- [ ] Every V3 row in spec 09 §2 is described.

## Tests (write first: red → green → refactor)

- [ ] Review against the data inventory.

## Blocked by

- [ ] T12.1

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T17.2] Add the retention clean-up job

**T17.2** · P1 · Size S · Slice F · Epic: v3-release

## User story

As the owner, old data is removed on schedule.

## Context

Retention rules are in D44 and data model §9.

## Scope

- A daily scheduled Lambda that clears descriptions and embeddings of jobs closed for 90+ days, deletes runs older than 90 days (except each search's latest), and deletes notifications older than 90 days.

## Acceptance criteria

- [ ] It deletes exactly what D44 says, and nothing else.

## Tests (write first: red → green → refactor)

- [ ] Integration tests with a fixed clock.

## Blocked by

- [ ] T14.4

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

## [T17.3] Get V3 ready for the beta

**T17.3** · P1 · Size M · Slice F · Epic: v3-release

## User story

As the owner, I can run the V3 beta knowing the pipeline is reliable and within budget.

## Context

The V3 beta question: do daily matches arrive reliably, without duplicates, and feel relevant?

## Scope

- Full staging run from the schedule to an email received by a test inbox.
- 100× duplicate message test.
- Rehearse a DLQ replay.
- Check the monthly cost forecast against £10–£20.
- Record the ranking evaluation results (T12.7).

## Acceptance criteria

- [ ] Every V3 condition in the roadmap's "done when" is met.

## Tests (write first: red → green → refactor)

- [ ] Results recorded in the issue.

## Blocked by

- [ ] all P0

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V3) and the decision register `docs/implementation/README.md`.

---

# V4

## [T18.1] Let users export their data

**T18.1** · P0 · Size M · Slice A · Epic: data-rights

## User story

As a user, I can download all the data BuzzScout holds about me.

## Context

Export arrives in V4 next to self-service deletion (D34).

## Scope

- `GET /api/account/export` returns JSON with the account, Profile, saved searches with runs and matches, applications and notifications.
- A "Download my data" button in Settings.

## Acceptance criteria

- [ ] The export contains every user-owned row and nothing from other users.

## Tests (write first: red → green → refactor)

- [ ] Integration test against seeded data for two users.

## Blocked by

- [ ] V3 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V4) and the decision register `docs/implementation/README.md`.

## [T18.2] Rate limit every signed-in route

**T18.2** · P0 · Size S · Slice A · Epic: data-rights

## User story

As the owner, signed-in users can't overload the service.

## Context

V1 limits guest searches; V2 limits auth and runs. V4 covers every remaining route (D11).

## Scope

- Per-user limits on all signed-in routes using the existing Postgres limiter.
- Limits in configuration.

## Acceptance criteria

- [ ] Over-limit responses are 429 with `Retry-After`.

## Tests (write first: red → green → refactor)

- [ ] Route tests at the limit.

## Blocked by

- [ ] V3 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V4) and the decision register `docs/implementation/README.md`.

## [T19.1] Write and rehearse the runbooks

**T19.1** · P0 · Size M · Slice B · Epic: operations

## User story

As the owner, I know what to do when something breaks, and I've practised it.

## Context

Runbooks are listed in spec 08.

## Scope

- Runbooks for: provider outage, embedding provider outage, DLQ replay, failed workflow, database restore, cost spike, leaked secret.
- Rehearse each one in staging and note the time it took.

## Acceptance criteria

- [ ] Every runbook has been rehearsed at least once.

## Tests (write first: red → green → refactor)

- [ ] Rehearsal notes recorded in the issue.

## Blocked by

- [ ] V3 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V4) and the decision register `docs/implementation/README.md`.

## [T19.2] Add budget alarms and pause switches

**T19.2** · P0 · Size S · Slice B · Epic: operations

## User story

As the owner, costs can't run away without me knowing, and I can pause spending quickly.

## Context

The budget is £10–£20 a month (D10).

## Scope

- Alerts at £10 and £15 on GCP and AWS.
- Documented switches to pause the schedule, the digest sending and the on-demand queue.

## Acceptance criteria

- [ ] Each pause switch has been tested in staging.

## Tests (write first: red → green → refactor)

- [ ] Staging test of each switch.

## Blocked by

- [ ] V3 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V4) and the decision register `docs/implementation/README.md`.

## [T20.1] Run an accessibility review

**T20.1** · P1 · Size M · Slice C · Epic: quality

## User story

As a user with assistive technology, every BuzzScout screen works for me.

## Context

Target WCAG 2.2 AA (design 04).

## Scope

- Review every screen with keyboard, screen reader and zoom at 320 px.
- Fix or log every issue found.

## Acceptance criteria

- [ ] No critical or serious issues remain.

## Tests (write first: red → green → refactor)

- [ ] Axe in CI plus the manual review notes.

## Blocked by

- [ ] V3 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V4) and the decision register `docs/implementation/README.md`.

## [T20.2] Run a security review

**T20.2** · P1 · Size M · Slice C · Epic: quality

## User story

As the owner, I know the V1–V3 system has no obvious security holes.

## Context

Covers the checks in spec 09 for every version so far.

## Scope

- Review auth, ownership checks, IAM roles, secrets, logs and dependency audit.
- Fix or log every finding.

## Acceptance criteria

- [ ] No high-severity findings remain open.

## Tests (write first: red → green → refactor)

- [ ] Findings and fixes recorded in the issue.

## Blocked by

- [ ] V3 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V4) and the decision register `docs/implementation/README.md`.

## [T20.3] Write the ranking report and get V4 ready

**T20.3** · P1 · Size S · Slice C · Epic: quality

## User story

As the owner, I can see how good the ranking is and decide whether V5 experiments are worth it.

## Context

Uses the evaluation set from T12.7 plus beta feedback.

## Scope

- Rerun the evaluation, add beta feedback, write a short report with the weakest search types.
- Check every V4 condition in the roadmap.

## Acceptance criteria

- [ ] The report lists which V5 experiments (if any) are worth trying and why.

## Tests (write first: red → green → refactor)

- [ ] Report attached to the issue.

## Blocked by

- [ ] T20.1
- [ ] T20.2

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V4) and the decision register `docs/implementation/README.md`.

---

# V5

## [T21.1] Experiment: LLM reranking

**T21.1** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether LLM reranking makes results meaningfully better.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: hybrid ranking stops improving on the evaluation set below the target precision.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- Compare hybrid against hybrid plus LLM reranking on the evaluation set: precision@10, nDCG@10, latency and cost per user per month.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.

## [T21.2] Experiment: CV upload and a richer Profile

**T21.2** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether a CV upload or work history improves matching enough to justify the privacy cost.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: testers ask for it and the evaluation suggests the Profile is too thin.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- Compare ranking with the current Profile against ranking with extracted CV text on a labelled set.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.

## [T21.3] Experiment: Approximate vector index

**T21.3** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether an HNSW index is needed.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: the catalogue reaches about 100,000 embedded open jobs or vector queries become slow.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- Compare query time and recall with and without HNSW on a copy of production data.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.

## [T21.4] Experiment: Distributed Map or child workflows

**T21.4** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether the daily workflow needs to split its matching stage.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: active saved searches get close to the workflow history limit.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- Load test the workflow with synthetic searches and record events, time and cost.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.

## [T21.5] Experiment: Shared search definitions

**T21.5** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether sharing work between identical searches is worth the complexity.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: measured matching cost is significant and many searches share criteria.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- Measure how many active searches share criteria and how much time sharing would save.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.

## [T21.6] Experiment: More job sources and smarter polling

**T21.6** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether adding providers or polling boards at different rates is worth it.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: testers report missing employers on other ATS platforms, or daily refresh is too slow.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- List missing employers by provider and measure refresh time per board.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.

## [T21.7] Experiment: Duplicate jobs across sources

**T21.7** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether jobs from different boards should be merged.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: duplicate postings appear in results.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- Count duplicates in the catalogue and test a matching rule on a sample.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.

## [T21.8] Experiment: Showing scores to users

**T21.8** · P1 · Size M · Slice A · Epic: experiments

## User story

As the owner, I decide with evidence whether showing a numeric match score helps users.

## Context

V5 only builds improvements that measurement supports (roadmap Phase 8). Start this experiment only when: the evaluation set shows scores are well calibrated.

## Scope

- Check the trigger is met and write down the numbers.
- Build the smallest prototype that answers the question, behind a configuration switch.
- Test calibration of scores against labels and ask testers which format helps them.
- Write an ADR with the decision, cost, risks and a rollback plan.

## Acceptance criteria

- [ ] An ADR records the decision with measured results.
- [ ] Nothing ships to users without the ADR being accepted.

## Tests (write first: red → green → refactor)

- [ ] Offline evaluation or load test results attached to the issue.

## Blocked by

- [ ] V4 done

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated (CLAUDE.md commands, plan) if affected

Reference: `docs/implementation/06_Implementation_Roadmap.md` (V5) and the decision register `docs/implementation/README.md`.
