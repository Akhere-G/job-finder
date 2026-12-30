# 04 — Content, Accessibility & QA

**Status:** Canonical (Markdown replacement for the 21 November 2026 `.docx`). **Decisions:** [`../implementation/README.md`](../implementation/README.md)
A testable standard for a job-discovery product that should feel calm, credible and genuinely useful.

## 01 Content principles

- **Be precise:** say what a match means ("Matches your location and remote preference"), not "Perfect for you".
- **Be source-led:** name the employer, link the official posting, show when it was last checked.
- **Respect job seekers:** no pressure ("You're falling behind") and no scarcity cues.
- **Light bee language:** one small touch ("Fresh find", "Nothing in the hive yet") at most; never at the cost of clarity.
- **Never invent certainty:** no fake testimonials, estimated hiring dates, growth figures or uncalibrated percentages.
- **Be actionable:** one useful next step and a clear reason.

## 02 Approved copy

| Context                | Copy                                                                           | Guardrail                                          |
| ---------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------- |
| Landing headline       | Stop job hunting. Start matching.                                              | A promise about effort, not a job guarantee        |
| Landing support        | Tell us what matters. We'll surface UK tech roles worth your time.             | Don't claim complete coverage                      |
| Fit summary            | Strong fit on role, location and remote work.                                  | No percentages (D17)                               |
| New role               | Fresh find: Backend Engineer at [Employer].                                    | Only for a currently open posting                  |
| Catalogue loading      | Loading results…                                                               | While the search is loading                        |
| No results             | No roles meet all your criteria yet. Try broadening a filter.                  | Don't imply the user reviewed anything             |
| Partial coverage       | Some employers couldn't be checked just now. Showing jobs last checked [time]. | Keep freshness honest                              |
| Rate limited           | You've reached the search limit. Try again in [n] minutes.                     | Give the real wait time                            |
| All caught up          | You're all caught up. Your next scheduled check starts tomorrow.               | Only when the daily run is active                  |
| Empty saved            | No saved jobs yet. Save a role to come back to it later.                       | Link to Search                                     |
| Updating matches       | Updating your matches. You can check your previous results while you wait.     | Shown for a pending or running on-demand SearchRun |
| Alerts paused          | Alerts are paused. New matches still appear in Signals.                        | Email preference does not pause matching           |
| Save failed            | Couldn't save that change. Your edits are still here—try again.                | Never clear the draft                              |
| External apply         | Apply on the employer's site                                                   | Never "Application sent"                           |
| Salary unknown         | Salary not listed                                                              | Never estimate salary                              |
| Salary not comparable  | Salary in [currency/period] — not compared                                     | Never convert (D29)                                |
| Location unknown       | Location not stated                                                            | Unknown is not excluded                            |
| Remote, region unclear | Remote (EMEA) — check UK eligibility                                           | From the location rules (D05)                      |
| Role closed            | This role has been removed from the employer's site.                           | Link back to results                               |

## 03 Accessibility baseline — WCAG 2.2 AA

Target [WCAG 2.2](https://www.w3.org/TR/WCAG22/) Level AA, confirmed by real-browser and assistive-technology checks; these documents are not a certification.

- **Colour:** normal text ≥ 4.5:1; large text ≥ 3:1; UI state indicators ≥ 3:1. Brand gold on cream is not used for normal text.
- **Focus and input:** visible focus on every control; logical DOM order; Escape closes dialogs; nothing hover-only.
- **Targets:** aim for 44 × 44 px on primary controls; never below the WCAG 2.2 minimum.
- **Zoom and reflow:** 200% text, 400% zoom and 320 px width without clipped salaries or horizontal scrolling.
- **Semantics:** one `h1` per page, ordered headings, labelled controls, `nav` and `main` landmarks, real buttons and links.
- **Announcements:** search progress, saves, status changes and errors announced with `aria-live` without moving focus.
- **Scores:** no meaning by colour alone; reasons are text.
- **Motion:** no required animation; respect reduced motion; nothing flashes.

## 04 Screen QA checklist

| Screen         | Functional checks                                                           | Accessibility and trust checks                                         |
| -------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Landing        | CTA routes; anchors; assets load                                            | Keyboard CTA; mobile reading order; examples labelled and not links    |
| Search         | Required fields; conditional salary fields; values kept after errors        | Errors linked to fields; numeric keyboards; labels and units           |
| Results        | Ordering; uniqueness; freshness; partial, empty, rate-limited, error states | Each job readable by a screen reader with its reasons and actions      |
| Job detail     | Apply link; save; closed role; missing fields                               | Apply link named and new-tab disclosed; "Salary not listed" explicit   |
| Saved          | Save, reload, remove, undo; corrupt storage                                 | Toggle state announced; list semantics                                 |
| Privacy        | Linked from footer and search                                               | Headings and readable tables                                           |
| Onboarding     | Step validation, resume, skip optional, back                                | Progress as text and `aria-current`                                    |
| Saved searches | Create, edit in place, run, pause, archive, view history                    | Unsaved-changes announcement                                           |
| Applications   | Status update, filter, undo, closed role                                    | Table headers or meaningful stacked markup                             |
| Signals        | Correct caught-up and empty states                                          | Empty, caught-up and error states distinct                             |
| Notifications  | Email digest opt-in and opt-out; mark read                                  | Switch state announced; verified-email and opt-in states are explained |
| Settings       | Save, retry, email preferences, delete account                              | Confirmation dialogs accessible                                        |

## 05 Visual and responsive QA

- Widths: 320, 360, 390, 600, 768, 1024, 1280, 1440 px, with long role and company names.
- Contrast-check every colour pair, especially gold links, sage labels, focus rings and disabled controls.
- Font loading failure: fallback fonts don't shift buttons or crop headings.
- Mobile: metadata rows wrap; filters stay labelled; no off-screen Save buttons.
- Screenshots in light mode and with reduced motion.
- Long-text test: 30% longer copy and £, $, € symbols without overlap.
- Hover effects only on interactive elements; focus and pressed states always visible.

## 06 Release-blocking conditions

Every version:

- Every displayed job links to a currently accessible employer or ATS source, or is labelled closed.
- No percentages, growth figures, recruiting timelines or testimonials are shown (D17, D18).
- Keyboard-only and screen-reader smoke tests pass for the version's main journey (Guest: Landing → Search → Results → Job detail → Save).
- At least one empty, failure and stale/partial state is tested on every data screen.
- The privacy notice matches what the version actually collects.

Account deletion, data requests and email digest preferences work end to end.

## 07 Decisions (formerly the open-issues log)

| Topic                      | Decision                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Score model                | Plain-language fit until scores are calibrated (D17)                                                               |
| Location and currency      | UK only; fixed location list; GBP default; no conversion (D05, D29)                                                |
| Onboarding structure       | Guest search uses one form; onboarding uses four progressive steps on all screen sizes                             |
| Source rights and coverage | Only public Greenhouse, Lever and Ashby boards from the curated catalogue; endpoints and terms verified before use |
| Employer metrics           | Not built (D18)                                                                                                    |
| Logo                       | Authoritative SVG and favicon still to be supplied (D28)                                                           |
| Application tracking       | Self-reported statuses (D16)                                                                                       |
| Testimonial                | Removed until real and consented                                                                                   |
| Authentication screens     | Design before the V2 accounts slice (T6.1)                                                                         |
