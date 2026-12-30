# 03 — UI/UX Design Specification

**Status:** Canonical · **Decisions:** [README](README.md) · **Detailed screen rules, copy and accessibility:** [`../design/`](../design/README.md)
**Brand:** BuzzScout — bee-inspired, calm and credible; honey-gold accent on a warm cream background. V1 is guest discovery; V2 adds accounts and saved searches; V3 adds daily matches and digests.

## 1. UX principles

- **Fast first value:** a useful shortlist before any sign-up.
- **Precision over noise:** show why each role ranked, when it was found and checked, and what is unknown.
- **No hidden application submission:** BuzzScout links to the employer; the user records what they did.
- **No silent loss:** show loading, stale data, partial coverage, rate limits and errors honestly.
- **Progressive disclosure:** short guest form; show advanced criteria and account features when applicable.
- **Accessible by default:** WCAG 2.2 AA as the target (see `../design/04_Content_Accessibility_and_QA.md`).

## 2. Routes and screens

Routes are fixed by decision D03 in the [README](README.md#routes); the version column says when each screen arrives.

| Version | Route                                                         | Screen                             | Core actions                                               | Mockup                                               |
| ------- | ------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| V1      | `/`                                                           | Landing                            | Start a search                                             | 01 Landing                                           |
| V1      | `/search`                                                     | Search form                        | Submit, reset                                              | 08 Onboarding (single-page form variant)             |
| V1      | `/jobs`                                                       | Results                            | View job, apply on employer site, save/unsave, edit search | 02 Signals (layout reference)                        |
| V1      | `/jobs/[jobId]`                                               | Job detail                         | Apply on employer site, save                               | 03 Role detail                                       |
| V1      | `/saved`                                                      | Saved jobs (browser-local)         | Open, remove                                               | 05 Saved (guest variant)                             |
| V1      | `/privacy`                                                    | Privacy notice                     | —                                                          | —                                                    |
| V2      | `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` | Authentication                     | Register, sign in, reset                                   | [Design 05](../design/05_Auth_Screens.md) (approved) |
| V2      | `/onboarding/complete`                                        | Onboarding completion              | Confirm career fields and start matching                   | —                                                    |
| V2      | `/onboarding`                                                 | Four-step onboarding (guests, D31) | Continue, back, skip optional, see jobs, create account    | 08 Onboarding                                        |
| V2      | `/searches`, `/searches/new`, `/searches/[searchId]`          | Saved searches                     | Create, edit, run, pause, archive, view history            | 07 Preferences (form reference)                      |
| V2      | `/saved`                                                      | Saved jobs (server)                | Open, remove, undo                                         | 05 Saved                                             |
| V2      | `/applications`                                               | Application tracker                | Filter, update status                                      | 05 Saved (status column)                             |
| V3      | `/signals`                                                    | Daily matches                      | Open, save, dismiss                                        | 02 Signals, 09 All caught up                         |
| V3      | `/notifications`                                              | Digest history                     | Mark read, manage preferences                              | 04 Alerts (adapted)                                  |
| V2      | `/settings`                                                   | Settings (D37)                     | Edit profile, manage digest opt-in, delete account         | 04 Alerts, 07 Preferences                            |
| V3      | Match details panel on `/jobs/[jobId]`                        | Profile-match explanation          | View reasons, give feedback                                | —                                                    |

Mockup numbers refer to the image map in `../design/README.md`. Mockup 06 Companies is not built (D18).

### Navigation

- Guest header: BuzzScout logo (links to `/`), "Search" (`/search`), "Saved" (`/saved`). Footer: privacy link.
- Signed-in navigation adds Signals, Notifications, Applications, Searches and an account menu.

## 3. Guest search form (`/search`)

| Field               | Required        | Input                                                                   | Validation and meaning                             |
| ------------------- | --------------- | ----------------------------------------------------------------------- | -------------------------------------------------- |
| Roles               | Yes             | Token input, 1–5 roles, each ≤ 60 characters                            | At least one non-blank role                        |
| Location            | Yes             | Select from the UK list (D05)                                           | Default "Anywhere in the UK"                       |
| Work mode           | Yes             | Single select: remote, hybrid, in-office, unspecified ("No preference") | `unspecified` matches all                          |
| Years of experience | No              | Whole number 0–50                                                       | Used to match title seniority (D26)                |
| Minimum salary      | No              | Positive whole number                                                   | Compared only when currency and period match (D29) |
| Salary period       | If salary given | year / day / hour                                                       | Default year                                       |
| Currency            | If salary given | GBP, EUR, USD                                                           | Default GBP                                        |
| Skills              | No              | Token input, up to 15, each ≤ 40 characters                             | Trimmed, lowercased, deduplicated                  |

Submitting navigates to `/jobs` using client-held criteria and the shared validation schema. Keep back and refresh working. For a shareable guest search, use deliberately selected, non-sensitive filters in a client-side URL fragment. Keep career information and private criteria outside URLs.

### Optional advanced filters

Optional: employment type (permanent, contract), industry (curated list), company size (micro 1–9, small 10–49, medium 50–249, large 250+), visa sponsorship. Keep seniority available in the data model. Evaluate a separate UI control alongside years of experience (D26). Unknowns are labelled “Not provided” and remain eligible unless the user explicitly requires confirmed metadata.

## 4. Results (`/jobs`)

**Card order:** job title → employer → location and work mode → salary or "Salary not listed" → fit summary (e.g. "Strong fit on role, location and remote work") → up to three reasons → missing information → source and "First seen … · Checked …" → **View job** and **Apply on the employer's site** → **Save**.

No percentages or match badges (D17). The numeric score only orders results.

**Toolbar:** result count, "Jobs checked between [oldest] and [newest]", edit search link, link to saved jobs.

**States (each with distinct copy):** loading, stale catalogue, partial coverage ("Some employers couldn't be checked. Showing jobs last checked [time]."), no results ("No roles meet all your criteria yet. Broaden a filter."), rate limited (with retry time), offline, error with retry. “All caught up” appears in Signals.

Back from a job detail returns to the same scroll position.

## 5. Job detail (`/jobs/[jobId]`)

Title, employer, location, work mode, salary or "Salary not listed"; "Why it fits" (reasons, when reached from a search) and "Missing information"; the employer's description as plain text in one section; source provider and board, posted date if published, first seen, last checked. "Apply on the employer's site" opens in a new tab with that disclosed. A closed job shows "This role has been removed from the employer's site" and a link back to results. No invented responsibilities, benefits or timelines.

## 6. Saved jobs

**Guest:** `localStorage` key `buzzscout:saved-jobs:v1` holding job ID, title, employer, apply URL and saved time. Never tokens or profile data. Corrupt or old-version data is discarded. Save toggle uses `aria-pressed`, announces the change and offers undo.

**Signed in:** saving sets `Application.review_state = saved`. On first sign-in the user is offered to import browser saves; duplicates are not created because `(user_id, job_id)` is unique; nothing is overwritten without confirmation.

## 7. Onboarding and accounts (V2)

```mermaid
flowchart TD
    A[Guest lands on BuzzScout] --> B[/onboarding as a guest: Role → Location → Salary → Must-haves/]
    A --> S[Searches without an account]
    B -->|Draft kept in the browser| J[See jobs as a guest]
    B --> C{Create an account to keep this?}
    J --> C
    S --> C
    C -->|Stay a guest| D[Browser-local saves and draft only]
    C -->|Sign up: email or Google| E[Better Auth]
    E -->|Fails| C
    E -->|Succeeds| F[Confirm career Profile and create first SavedSearch]
    F --> R[Accept initial matching request]
    R --> G[Review import of browser saves]
    G --> H[Saved search page]
```

Onboarding keeps the four guest-first steps (D31), with step validation, optional fields, progress text and `aria-current`. Keep criteria only in `buzzscout:onboarding:v1` across sign-in and the Google redirect. Offer guest discovery from the existing catalogue. After authentication, collect or confirm distinct career fields, create the professional Profile and initial SavedSearch, and run the first match immediately: in V2 the results are shown when the request returns; from V3 an accepted state is shown until the queued run completes. Better Auth supports email/password, Google, reset and sign-out. Sign-up requires age confirmation, and verification does not block sign-in.

Returning users go to Searches. Additional searches are independent and start matching immediately. Editing criteria updates the same search, increments its criteria version for meaningful changes and shows its latest run status. From V3, a career Profile edit refreshes its embedding as needed and reruns the user's active searches (in V2 the rules scorer doesn't use the Profile, so no rerun). Pause or archive keeps history and invalidates older pending work. Resume or “Run now” matches the existing catalogue. Keep previous results visibly dated until new results arrive, and let users navigate eligible run history by search.

## 8. Application tracker (`/applications`, V2)

An Application is the user's own record of a job, created when they save, dismiss or set a status (D16). Statuses:

| Status             | Shown as               |
| ------------------ | ---------------------- |
| `not_applied`      | "Not applied"          |
| `applied`          | "Applied"              |
| `user_withdrew`    | "Withdrawn"            |
| `company_rejected` | "Rejected by employer" |

Users move between all four in any order, with undo. A job removed from its source shows a "Role closed" label beside its status; the status itself doesn't change. Review state (`opened`, `saved`, `dismissed`) is separate and drives Saved and hides dismissed jobs from Signals.

## 9. Signals and notifications (V3)

Signals shows the latest completed results for each active search, with last successful run, freshness, queued or failed status and optional “New” for unopened recommendations. Dismissed and closed jobs are hidden from current recommendations and remain available in applicable history. Opening a match updates its seen state without creating an Application. “You're all caught up” requires earlier recommendations to have been reviewed. An empty first run gets an empty state. Current and prior results use distinct labels.

Notifications lists digest history from scheduled runs. Offer opt-in in Settings and per SavedSearch, with verification guidance. The system sends at most one daily email per SavedSearch with newly recommended eligible roles. Pausing a search stops its future digests. Turning off email alone keeps matching active.

## 10. Visual direction and components

From the approved mockups (provisional until brand assets are supplied, D28): warm cream page background, near-black ink text, honey-gold for primary actions and current navigation, sage green as a secondary accent, generous whitespace, section-led layouts, minimal icons, one primary action per page. Gold is not used for body text (contrast). No activity charts, growth figures, testimonials or hiring timelines.

Components (built when first needed, D24): `SiteHeader`, `SearchForm`, `TokenInput`, `JobCard`, `FitSummary`, `FreshnessLabel`, `SaveToggle`, `StatusMessage` (empty, error, partial, rate-limited), `ExternalApplyLink`. Account components include `AuthForm`, `OnboardingSteps`, `SavedSearchCard`, `ApplicationStatusSelect`. Digest UI uses a `NotificationList` and labelled email preferences.

Responsive: single column on mobile; results with a side summary from 1024 px; nothing essential scrolls horizontally down to 320 px.

## 11. Remaining open UX items

Brand tokens and logo (D28). Confirm copy and field controls for separate career data and desired role criteria.
