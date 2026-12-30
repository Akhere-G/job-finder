# 03 — UX Flows & Interaction Rules

**Status:** Canonical (Markdown replacement for the 21 November 2026 `.docx`). **Decisions:** [`../implementation/README.md`](../implementation/README.md)

## 01 Information architecture

- **Guest:** Landing → Search → Results → Job detail → employer's site. Saved jobs from the header.
- **Account:** Guest onboarding → Sign up or Sign in → first SavedSearch and matching status. Signed-in navigation includes independent searches, Signals, Applications, Notifications and Settings.

| Entry                                       | Destination                                    | Interaction contract                              |
| ------------------------------------------- | ---------------------------------------------- | ------------------------------------------------- |
| Landing "Start a search"                    | `/search`                                      | No sign-up wall                                   |
| Search "Show jobs"                          | `/jobs`                                        | Keep criteria for back and refresh                |
| Results "View job"                          | `/jobs/[jobId]`                                | Back restores scroll position and criteria        |
| "Save"                                      | Saved jobs                                     | Idempotent; shows "Saved"; undo available         |
| "Apply on the employer's site"              | Employer's page, new tab                       | Disclosed; never marks the job Applied            |
| "Edit search"                               | `/search` with values filled                   | Nothing lost                                      |
| Landing "Get started"                       | `/onboarding`                                  | No account needed until the last step (D31)       |
| Onboarding "Create an account to keep this" | `/sign-up`, then `/onboarding/complete`        | Answers carried through sign-up, including Google |
| "Save this search"                          | Sign in if needed, then `/searches/[searchId]` | Criteria carried through sign-in                  |
| Saved search "Save"                         | Same page                                      | Confirm only after the server saves               |
| "Enable email digests"                      | Account or SavedSearch preferences             | Only after an explicit click                      |

## 02 Journey A — first useful match (V1)

1. Landing: user chooses "Start a search".
2. Search: enters one or more roles, chooses a UK location and work mode; optionally years of experience, salary floor (with period and currency) and skills.
3. Results: BuzzScout refreshes any employer board not checked in the last 24 hours (V1–V2; from V3 the daily workflow keeps boards fresh), then shows ranked roles with reasons, missing information, source and freshness.
4. Job detail: user reviews the role and opens the employer's posting, or saves it.
5. Outcome: a relevant role, or an honest "No roles meet all your criteria yet" with a way to broaden the search.

**Decision points:** missing required field → inline error; no salary → no salary filter; some boards unavailable → results marked partial; no results → zero-results state (never "All caught up").

## 03 Journey B — keeping track (V2)

1. Signed-in user searches or opens a saved search.
2. Saves a role → `review_state = saved`; it appears on Saved.
3. After applying on the employer's site, sets the status to Applied on Saved or the job page.
4. Later sets Withdrawn or Rejected by employer. Closed roles show "Role closed".

## 04 Journey C — daily signal triage (V3)

1. Open Signals: matches from every active SavedSearch, each search with its last successful run time and count of new (unopened) matches.
2. Inspect the top match: title, employer, salary, work mode, source date, reasons.
3. Open the job; choose Save, Dismiss or Apply on the employer's site.
4. Saved roles appear on Saved. Nothing records an application automatically.
5. When every match is reviewed, show "You're all caught up" with the next run time.

## 05 Journeys D and E — independent searches (V2) and alerts (V3)

1. Complete the four-step guest draft, authenticate and confirm career data. The app creates the Profile and first SavedSearch and immediately accepts matching. Show when matching is queued.
2. Create more searches without changing existing searches. Edit criteria on the current ID or edit career fields to rerun affected active searches. Retain previous results in history and show their dates while matching updates.
3. Pause or archive to stop new runs and alerts for a search. History stays. Resume or run an active search from its detail.
4. Opt into email at account and search level. A verified address can receive at most one digest for a search and London day, only when it has new eligible recommendations. Digest history appears in Notifications.

## 06 State machines

| Entity               | States                                                | Rules                                                                                                           |
| -------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Application review   | opened, saved, dismissed                              | Set on explicit interaction. Dismissal hides current recommendations across searches.                           |
| Application progress | not_applied, applied, user_withdrew, company_rejected | User controls changes and undo. Job closure supplies a separate label.                                          |
| JobMatch             | unopened, seen                                        | A completed run keeps its selected results and positions.                                                       |
| Job                  | open, closed                                          | Complete source retrieval determines closure. Historical items retain a closed label.                           |
| Catalogue coverage   | current, partial, stale                               | Preserve last good information when boards fail. Show source times.                                             |
| SearchRun            | pending, running, complete, failed, superseded        | Show accepted work and last successful results distinctly. Queue retries and scheduled recovery are observable. |
| SavedSearch          | active, paused, archived                              | Active searches run independently. Pause and archive preserve history and invalidate in-flight work.            |
| Form                 | clean, dirty, saving, saved, error                    | Errors keep the draft.                                                                                          |

## 07 Component interaction contracts

| Pattern             | Keyboard and semantics                                               | Feedback and recovery                                  |
| ------------------- | -------------------------------------------------------------------- | ------------------------------------------------------ |
| Top nav             | `nav` landmark, `aria-current="page"`, logical tab order             | Visible focus; active state not colour-only            |
| Job list            | Each job a list item with a heading; actions are named links/buttons | Back restores position                                 |
| Save                | `button` with `aria-pressed`; change announced                       | Disabled during the request; rolls back on error; undo |
| Email digest toggle | `role="switch"` with `aria-checked` and label                        | Shows "on" only after success                          |
| Dialogs (if used)   | Focus trapped, labelled title, Escape closes                         | Focus returns to the trigger; typed values kept        |
| Form validation     | Label, description and error linked to the input                     | Specific correction, never "Something went wrong"      |
| External apply      | Link text names the employer's site; new-tab disclosure              | Never implies an application was submitted             |
| Status select       | Native `select` or listbox with label                                | Saved state announced; undo                            |

## 08 Flow acceptance tests

- A new user starts on Landing and reaches results with only the required fields.
- A saved job is still saved after a reload and can be removed.
- Returning from a job keeps the results' criteria and scroll position.
- A closed job is labelled and links back to results.
- Partial coverage, no results, rate limited and error states each have distinct copy.
- Pausing a saved search stops its runs and alerts but keeps its history.
- "All caught up" appears only after matches existed and were all reviewed.
- A failed save keeps the user's input and offers retry.
- All key flows work keyboard-only at 200% zoom.

## 09 Measurement

Use structured logs, database counts and consented beta feedback (D20 and D35). UX health signals include time to first useful result, share of opened roles saved, zero-result rate, partial coverage and on-demand run latency.
