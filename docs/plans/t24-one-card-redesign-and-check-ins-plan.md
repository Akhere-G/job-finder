# T24 · One-card redesign, application statuses and check-ins

Status: **approved by the owner**, 25 Dec 2026 (D68–D71 as written; thresholds 14/10/7 days; input borders stay #d6cab3 as an accepted WCAG 1.4.11 gap; "Not for me" jobs appear under a "Not for me" filter on Applications so a dismissal can be undone; statuses ship as a data migration using the §4 mapping). Builds on the T23 profile-first restructure ([plan](v4-profile-first-restructure-plan.md), issues #302–#319). Mockup: [docs/design/profile-first-mockups/index.html](../design/profile-first-mockups/index.html) (screen and state switches at the top; screenshots in `screenshots/`). Home page art: [concept 3](../design/homepage-hive-concepts/3-honeycomb-ground.png). Tickets: `t24-tickets.json`; GitHub [project 8](https://github.com/users/Akhere-G/projects/8), milestone "T24 — one-card redesign and check-ins", issues #320–#337.

## 1. Why

The current pages are built from many small cards, side rails and dark outlines. That reads as generic and makes long lists tall and noisy. Job seekers also stop updating their tracker after applying, so the tracker goes stale and we never learn what happened. This release:

1. gives every page one calm structure (title, one to three big cards, spacing and dividers inside);
2. makes the job row the same everywhere, with one actions menu;
3. tracks the full journey (saved → applied → interviewing → hired, or withdrew/rejected);
4. asks, gently and rarely, what happened to recent applications.

## 2. Design rules (owner direction)

Recorded in the `ui-ux-audit` skill as owner preferences; the design docs and the `/design-system` page must match.

- **Cards.** Page title above one to three big cards covering the whole content. No per-section cards, no side rails. Inside a card, subsections are separated by spacing and their heading (no separator line above a heading). Lists sit in one card with thin dividers between rows.
- **Grouping.** Long lists grouped by a natural key use accordions inside the card: title = group name + count, content = the rows.
- **Rows.** One shared job row on Jobs, Search and Applications; actions live in a ⋯ menu at the far right, beside any primary control (Save, status dropdown).
- **Titles.** No subtitles under page titles unless they add something the page cannot show.
- **Controls outside the card.** Sort toggles, filter chips and pagination sit outside the results card.
- **Borders.** Light borders on light inputs, secondary buttons, cards and rows; darken only on hover. Primary buttons get a border just darker than their fill. Selected states use a soft accent tint, never a dark bottom border, inset underline or thick left border. A dark accent line is fine only where it reads as intentional (the underline under highlighted text). Focus rings stay strong. Input borders below 3:1 are a known WCAG 1.4.11 trade-off to confirm, not to darken silently.
- **States.** Every page has loading (skeleton rows; Scout for waits over a second or two), empty and error states with the Scout mascot (moods: rest, happy, searching, worried) and one next action.
- **Home page.** Concept 3: flat two-tone honeycomb along the bottom of the hero, decorative only.

## 3. Pages

| Page                   | Structure                                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jobs                   | Title "Jobs". One card: an accordion per day (Today open; title "Today · Thu 25 Dec", count "6 new"/"4 jobs"), shared rows, footer line "Matching on …" with Edit profile                                           |
| Search                 | Title, form, sort toggles, status line, one results card, pagination below                                                                                                                                          |
| Job detail             | Back link, one card: header (title, facts, verdict, badges, Apply, Save, Mark as applied, ⋯), How it fits you, What they're asking for, About this listing                                                          |
| Applications           | Title, status chips with counts (All, Saved, Applied, Interviewing, Withdrew, Rejected, Hired), one card of rows: "Updated …", status dropdown, ⋯ (View job, Open on employer ↗, Unsave / Remove from Applications) |
| Profile                | Title, one card: CV row, What you're looking for, Experience, Projects, Other skills, Save                                                                                                                          |
| First run / onboarding | Title, one card each; onboarding shows a step list and "Check what we found"                                                                                                                                        |

"Add a note" in the mockup menu is **not** in scope (no notes column); drop it from the build.

## 4. Application statuses (D69)

`applications.status` becomes a nullable `saved | applied | interviewing | withdrew | rejected | hired`. `NULL` means the job is not tracked (only opened, or marked "Not for me"); the tracker lists rows where status is not null. `review_state` shrinks to `opened | dismissed` ("Not for me"); `saved` moves from `review_state` into `status`. Rows are still created only by user actions (ADR-007).

| Old                                    | New                                       |
| -------------------------------------- | ----------------------------------------- |
| `not_applied` + `review_state = saved` | `status = saved`, `review_state = opened` |
| `not_applied` + `opened`               | `status = NULL`, `opened`                 |
| `not_applied` + `dismissed`            | `status = NULL`, `dismissed`              |
| `applied`                              | `applied`                                 |
| `user_withdrew`                        | `withdrew`                                |
| `company_rejected`                     | `rejected`                                |

Because T23.2 resets the database (no users), the migration can be a plain enum replacement inside the T23 reset; if T24 lands after real users exist, it needs the mapping above as a data migration. `applyApplicationChange` stays the only place that decides transitions; `appliedAt` is set the first time the status reaches `applied` or later stages; `statusChangedAt` drives check-ins. Any status may follow any other (people correct mistakes).

## 5. Check-ins (D70)

- **When.** On app load for a signed-in person, at most once every 7 days (`users.check_in_due_at`), and never on the first visit of the day after sign-up.
- **Which jobs.** Up to 3, oldest change first: `applied` with `status_changed_at` 14+ days ago, or `interviewing` 10+ days ago, not asked in the last 14 days (`applications.last_check_in_at`), job not deleted. Closed roles are still asked about.
- **Answers.** Applied → I got an interview / They said no / I withdrew / No news yet. Interviewing → I got the job / They said no / I withdrew / Still interviewing. "No news"/"Still" only stamps `last_check_in_at`.
- **Flow.** One job per card; Scout replies with a short pun ("Hot honey! That's great news.", "There are plenty more jobs in the hive.", "You've been a busy bee!"), then the card slides out and the next slides in; final "All caught up. Sweet!". "Ask me later" or closing sets `check_in_due_at` to +7 days. Reduced motion swaps without sliding. Modal with focus trap, Escape, focus return, `aria-live` for replies.
- **API.** `GET /api/check-ins` returns up to 3 `{ jobId, title, company, status, statusChangedAt }` and sets nothing; `POST /api/check-ins/answers` `{ jobId, answer }` (origin check, owner-scoped, applies the status through `applyApplicationChange`, stamps `last_check_in_at`); `POST /api/check-ins/snooze`. All in the isolation matrix.
- **Privacy.** Stores only the status change and timestamps already covered by Applications; privacy notice gains one line.
- **Switch.** `CHECK_INS_ENABLED` (default `true`, owner's "no users until finished" rule), so it can be turned off without a deploy of new code.

## 6. Engineering notes

- Primitives in `components/ui/`: `PageCard` (+ `PageCardSection`), `RowList` (dividers), `Accordion` (native `details`/`summary` styled, or Radix if keyboard needs demand), `ActionsMenu` (button + menu, roving focus, Escape), `StateBlock` (mascot mood, title, text, actions), `SkeletonRows`, `ScoutIllustration` moods `searching` and `worried`. Add each to `/design-system` and its axe spec.
- `components/jobs/JobRow.tsx` v2 replaces the current row; variants by slot (`trailing`: Save, status select), not by page.
- Border tokens: `--border` #d6cab3, `--border-strong` #8c8069 (hover). Work started on branch `design/lighter-borders` (uncommitted: inputs, buttons, banner, nav, tracker chips, featured row).
- No new dependencies expected; the slide animation is CSS keyframes.

## 7. Tickets

| #             | Ticket                                                                           | Type             | Depends on                  |
| ------------- | -------------------------------------------------------------------------------- | ---------------- | --------------------------- |
| T24.1 (#320)  | Decisions D68–D71, design docs and CLAUDE.md                                     | design, docs     | —                           |
| T24.2 (#321)  | Light borders and soft selected states (finish `design/lighter-borders`)         | design, frontend | —                           |
| T24.3 (#322)  | Layout primitives: PageCard, RowList, Accordion, ActionsMenu                     | frontend         | T24.2                       |
| T24.4 (#323)  | State primitives: StateBlock, SkeletonRows, Scout moods                          | design, frontend | T24.2                       |
| T24.5 (#324)  | Shared JobRow v2 with actions menu                                               | frontend         | T24.3                       |
| T24.6 (#325)  | Application status enum: saved, applied, interviewing, withdrew, rejected, hired | db               | T23.2 (#303)                |
| T24.7 (#326)  | Application status rules and API for the new statuses                            | backend          | T24.6                       |
| T24.8 (#327)  | Applications page: one card, six status chips, row menu                          | frontend         | T24.5, T24.7                |
| T24.9 (#328)  | Check-in columns and eligibility query                                           | db, backend      | T24.6                       |
| T24.10 (#329) | Check-in API: list, answer, snooze                                               | backend          | T24.9, T24.7                |
| T24.11 (#330) | Check-in popup with Scout replies and slide animation                            | frontend         | T24.10, T24.4               |
| T24.12 (#331) | Jobs page: date accordions in one card                                           | frontend         | T24.5, #312                 |
| T24.13 (#332) | Search page: one results card, pagination outside                                | frontend         | T24.5, #313                 |
| T24.14 (#333) | Job detail in one card                                                           | frontend         | T24.3, #314                 |
| T24.15 (#334) | Profile, first run and onboarding in one card                                    | frontend         | T24.3, #304                 |
| T24.16 (#335) | Loading, empty and error states on every page                                    | frontend, qa     | T24.4, T24.8, T24.12–T24.15 |
| T24.17 (#336) | Home page honeycomb background (concept 3)                                       | design, frontend | T24.2                       |
| T24.18 (#337) | Config switch, isolation matrix, smoke test and release                          | devops           | T24.10, T24.16              |

## 8. Decisions for the owner

| ID  | Proposal                                                                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| D68 | One-card page layout and the border rules in §2 are the design standard for all pages                                                          |
| D69 | Application status is nullable saved, applied, interviewing, withdrew, rejected, hired (NULL = not tracked); "Not for me" stays a review state |
| D70 | Check-ins: up to 3 jobs, at most weekly, applied 14+ days or interviewing 10+ days unchanged; snooze 7 days                                    |
| D71 | Home page uses honeycomb concept 3 as its only decorative art; working pages carry none                                                        |

Open: thresholds (14/10/7 days); whether "Not for me" rows should appear anywhere (proposed: no); input border contrast trade-off (proposed: keep #d6cab3, revisit after an accessibility check).
