# 02 — Screen Design Specification

**Status:** Canonical (Markdown replacement for the 21 November 2026 `.docx`). **Decisions:** [`../implementation/README.md`](../implementation/README.md) · **Mockups:** [README](README.md#mockup-map)
**Reading key:** [VISIBLE] seen in mockups; [RULE] required behaviour; [JOURNEY] guest or account context.

## 01 Screen inventory and navigation

| Screen         | Route                                                | Version · journey                               | Purpose                                                                                 |
| -------------- | ---------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| Landing        | `/`                                                  | V1 · Guest                                      | Explain BuzzScout and start a search                                                    |
| Search         | `/search`                                            | V1 · Guest                                      | Enter preferences                                                                       |
| Results        | `/jobs`                                              | V1 · Guest                                      | Review a ranked shortlist                                                               |
| Job detail     | `/jobs/[jobId]`                                      | V1 · Guest                                      | Inspect a role and go to the employer's site                                            |
| Saved jobs     | `/saved`                                             | V1 · Guest (browser) or account                 | Return to saved roles                                                                   |
| Privacy        | `/privacy`                                           | V1 · Guest                                      | Privacy notice                                                                          |
| Onboarding     | `/onboarding`                                        | V2 · Account                                    | Four steps: Role, Location, Salary, Must-haves; guests complete it before sign-up (D31) |
| Saved searches | `/searches`, `/searches/new`, `/searches/[searchId]` | V2 · Account                                    | Manage named criteria (Preferences mockup)                                              |
| Applications   | `/applications`                                      | V2 · Account                                    | Track self-reported status                                                              |
| Signals        | `/signals`                                           | V3 · Account                                    | Daily matches feed, including "All caught up"                                           |
| Notifications  | `/notifications`                                     | V3 · Account                                    | In-app digest history and email opt-in                                                  |
| Settings       | `/settings`                                          | V2 · Account (profile, digests, delete account) | Profile and data control (D34, D37)                                                     |

**Navigation [VISIBLE, adapted]:** top horizontal nav. Guests see Search and Saved. Accounts also see Signals, Notifications, Applications, Searches and an account menu. Landing has "How it works" and "Start a search"; also "Get started" (onboarding) and "Sign in". Onboarding uses a reduced header. Job detail is a child of Results, Signals or Saved.

**Source note:** sample data in mockups is invented. Currency and locale come from the user's criteria; GBP is the default (D29).

## 02 Landing (`/`)

**Purpose:** understand BuzzScout at a glance and start a search.

| Aspect        | Specification                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout        | Top nav; asymmetric headline; Scout illustration; example result rows; how-it-works strip; what you control; trust section                                          |
| Interactions  | "Start a search" → `/search`; "See how it works" → in-page anchor                                                                                                   |
| Content rules | Above the fold: value proposition, one primary CTA, example rows labelled "Example". No testimonials (none are real yet). Don't repeat the same promise three times |
| Edge states   | Example rows are not links                                                                                                                                          |
| Responsive    | Stack headline, one simplified illustration, short example; collapse nav; no horizontal overflow                                                                    |
| Acceptance    | CTA works by keyboard and touch; examples can't be mistaken for live jobs; no invented social proof                                                                 |

## 03 Results (`/jobs`) — layout from the Signals mockup

**Purpose:** find the first genuinely relevant role with minimal scanning.

| Aspect        | Specification                                                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout        | Heading with check times; ordered job list; summary of the search criteria with "Edit search"                                                                                                       |
| Interactions  | View job → `/jobs/[jobId]`; Apply on the employer's site; Save; Edit search → `/search` with values kept                                                                                            |
| Content rules | Title, employer, location, work mode and salary first. A plain-language fit summary and up to three reasons; no percentages (D17). Jobs are unique; show source and first-seen / last-checked times |
| Edge states   | Loading; catalogue stale; partial coverage; no results; rate limited; offline; error                                                                                                                |
| Responsive    | One column; criteria summary above the list on mobile                                                                                                                                               |
| Acceptance    | Every job has title, employer, source link and last-checked time. Unknown salary says "Salary not listed", never £0 or an estimate                                                                  |

## 04 Job detail (`/jobs/[jobId]`)

**Purpose:** decide whether to save the role or apply on the employer's site.

| Aspect        | Specification                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Layout        | Title, employer, location, salary, work mode; Save; Apply on the employer's site; sections: Why it fits, Missing information, Description (employer's text), Source and freshness                                        |
| Interactions  | Save; Apply opens the employer's page in a new tab (disclosed). When signed in, the user can set their application status after returning                                                                                |
| Content rules | Separate employer-published facts from BuzzScout's reasons. Link to the original posting. Unknowns shown as "Not listed". No responsibilities, benefits or timelines that the posting doesn't state as separate sections |
| Edge states   | Closed or removed role; partial description; unknown job ID (404)                                                                                                                                                        |
| Responsive    | Sections stack; Apply stays reachable without covering content; large tap targets                                                                                                                                        |
| Acceptance    | No invented salary, benefits or timeline; source and posting age visible                                                                                                                                                 |

## 05 Alerts → Notifications and Settings (V3; Settings starts in V2)

**Purpose:** timely relevant updates without notification fatigue.

| Aspect        | Specification                                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------- |
| Layout        | `/notifications`: digest history by SavedSearch. `/settings`: account email preference and verified address guidance |
| Interactions  | Enable/disable email digests and set preferences per search. Pause a search on its detail page                       |
| Content rules | Email digest (D54). Show last sent date. One digest per search per London day                                        |
| Edge states   | Email unverified; preferences off; paused searches; no notifications; delivery failure                               |
| Responsive    | Each notification a row with summary and link                                                                        |
| Acceptance    | Toggles show "on" only after the server saves; failures offer retry; users can turn email off at any time            |

## 06 Saved jobs (`/saved`) and Applications (`/applications`)

**Purpose:** find saved roles and keep a light record of what you did.

| Aspect        | Specification                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Layout        | Guest: list of saved jobs (title, employer, saved date, link, remove). Account: filters (status, location, sort), list or table, no charts |
| Interactions  | Open job; remove; when signed in, update status (Not applied, Applied, Withdrawn, Rejected by employer)                                    |
| Content rules | Status is self-reported (D16). Reminders are not built                                                                                     |
| Edge states   | No saved jobs; role closed ("Role closed"); no results after filtering; failed update                                                      |
| Responsive    | Table becomes stacked rows: title and employer, then location, salary and status                                                           |
| Acceptance    | Changes survive reload and can be undone                                                                                                   |

## 07 Company watchlist — not built (D18)

The Companies mockup is kept for reference only. Deferred (D18).

## 08 Saved search editor (`/searches/[searchId]`, V2) — from the Preferences mockup

**Purpose:** control matching criteria without repeating onboarding.

| Aspect        | Specification                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Layout        | Sections for roles, location, work mode, years of experience, salary floor, skills; optional advanced filters, lifecycle and digest preferences                                      |
| Interactions  | Edit in place; run now; pause/resume; archive; view run history                                                                                                                      |
| Content rules | Location from the UK list (D05). Salary compared only in the same currency and period (D29). Show missing info as unknown. Explicit positive-proof requirements can exclude unknowns |
| Edge states   | Validation error; unsaved changes; save success; network failure; queued, failed or superseded run; criteria with no matches                                                         |
| Responsive    | Full-width fields; Save always reachable                                                                                                                                             |
| Acceptance    | Unsaved changes are announced; save persists; every field and unit is labelled                                                                                                       |

## 09 Search form (`/search`) and Onboarding (`/onboarding`)

**Purpose:** collect enough preferences for a useful first result.

| Aspect        | Specification                                                                                                                                                                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout        | Guest search: one form with the [documented fields](../implementation/03_UI_UX_Design_Specification.md#3-guest-search-form-search). Onboarding: reduced header and four progressive steps (Role, Location, Salary, Must-haves) with a step indicator |
| Interactions  | Enter roles, location, work mode, experience, salary, skills; continue, back, save for later                                                                                                                                                         |
| Content rules | Only roles, location and work mode are required. No salary means no salary filter                                                                                                                                                                    |
| Edge states   | No role; invalid salary; skipped optional fields; interrupted session resumes                                                                                                                                                                        |
| Responsive    | Single column; Submit/Continue always visible; numeric keyboard for salary and experience                                                                                                                                                            |
| Acceptance    | A new user reaches results with only the required fields; optional fields can be skipped                                                                                                                                                             |

## 10 All caught up (`/signals`, V3)

**Purpose:** reassure someone who has reviewed every new match, and offer one next step.

| Aspect        | Specification                                                                                                                                                           |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout        | Small Scout illustration; message; what happens next; edit search; optional email digests                                                                               |
| Content rules | Only when there were matches and all have been opened (JobMatch `seen_at`, D51). If there were none: "No new matches yet". Dismissed jobs and closed roles never appear |
| Edge states   | Caught up, no matches, run failed, offline and loading are distinct                                                                                                     |
| Acceptance    | Never says scanning continues unless the daily run is active for that saved search; digest consent is explicit                                                          |

## Shared rules

- **Freshness:** real timestamps only; never a hardcoded "Updated 4 min ago".
- **Provenance:** every job shows its source and last-checked time.
- **Scores:** plain-language fit and reasons; no percentages until calibrated (D17).
- **Currency:** from the user's criteria; GBP by default; never converted (D29).
- **Honesty:** "Apply on the employer's site" never implies an application was sent.
- **Privacy:** saved jobs and account preferences are private to the user and deletable.
- **Visual consistency:** section-led layouts, minimal icons, one primary action per page.
