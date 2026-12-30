# BuzzScout UI/UX audit (Phase 1)

25 Dec 2026. Scope: the live app on `main` (d9730fe) run locally against 6,782 real jobs from the 150-board catalogue, plus the T23 profile-first mockups. Viewed: `/`, `/search`, `/jobs` results, `/jobs/[id]`, `/sign-up`, `/design-system` at 1440 px and 375 px. Signed-in pages (Applications, Settings, Signals, Saved searches) were reviewed **from code only**, because the local database has no accounts. Nothing has been changed yet.

## 1. Current design direction

A warm "honey and meadow" look: cream background, honey-yellow primary, sage for positive states, a bee mark, Geist, low shadows. **This is a real identity, not a generic SaaS template, and it is worth keeping.** The problems are not the palette. They are:

- **Everything is loud.** There are 45 `font-extrabold` uses, 16 different font sizes (9 of them arbitrary values like `text-[0.9375rem]`, `text-[2.1rem]`), and job titles, employer names, links and labels all bold at once.
- **Decoration in working screens.** Every page header carries a radial-gradient "hill"; hills also run along the bottom of every page; empty states use a Scout illustration; the search form has a "Tips" rail with the bee saying "A few details now help us bring you better matches."
- **Too much said per job.** Each result says why it fits three times (summary line, three reason chips, the "Best match" label), then adds a provenance line and three actions.
- **Pills everywhere.** Badges, reason chips, tokens, filter chips, tick circles and the avatar are all `rounded-full`, so status, data and controls look the same.

## 2. Most significant problems

### Critical

| #   | Problem                                                                                                                          | Evidence                                                                                                                                                                                                                                         | Effect on the job seeker                                                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | **Ranking contradicts its own explanation.**                                                                                     | Search "Frontend Engineer, 4 years, London": results 1–2 are _Senior_ Frontend Engineer, result 3 is _Frontend Engineering Lead_ (£140–180k). The top result's detail page says Experience: **✕ Doesn't match**, yet it's labelled "Best match". | Breaks trust on the first screen; exactly the "above my pay grade" frustration. Fixed by T23.8 (rules v3, seniority gate); the UI must never call a result with a failed level check "Best match". |
| C2  | **Navigation has six member destinations** for one job: Signals, New search, Saved searches, Saved, Applications, Notifications. | `lib/domain/site-navigation.ts`                                                                                                                                                                                                                  | Fixed by T23.14 (Jobs, Search, Applications).                                                                                                                                                      |

### High

| #   | Problem                                                                                                                                                                                                                       | Evidence                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | **Job rows are too tall to scan.** ~440 px per job at 375 px wide (2 per screen), ~230 px at 1440 px.                                                                                                                         | `components/jobs/JobRow.tsx`: summary + `ReasonChips` restating it + provenance line + "View job", "Save", "Apply on the employer's site" |
| H2  | **No type scale discipline.** 16 sizes, 4 weights, `extrabold` used for body-level elements (row titles, empty-state headings, page heroes, labels like "BEST MATCH").                                                        | grep of `app/` and `components/`                                                                                                          |
| H3  | **Hard-coded colours outside the tokens**: `#ebe5d8`, `#4a4237` (grey badge, ExampleTag), `#5c4510` ("Best match" label), `color-mix(...)` in the danger button. `design-tokens.test.ts` can't check them.                    | `components/ui/badge.tsx`, `JobRow.tsx`, `button.tsx`                                                                                     |
| H4  | **Decoration on functional screens**: `PageHero` radial-gradient hill on every page, `Hills` band in `app/layout.tsx`, Scout illustration in every `EmptyState`, `ScoutNote` tips rail on `/search`.                          | `components/ui/page-hero.tsx`, `hills.tsx`, `empty-state.tsx`, `app/search/page.tsx`                                                      |
| H5  | **The results rail says the same thing three ways**: "Your search" summary list, a refine form with the same fields, and an "Edit search" button; skills shown lower-case ("react, typescript") while the form shows "React". | `/jobs` right rail                                                                                                                        |
| H6  | **Search form is a long single column at desktop** (7 fields, one per row, half the width unused) beside a tips rail; roles need "Add another role" plus a separate years box per role.                                       | `/search`                                                                                                                                 |

### Medium

| #   | Problem                                                                                                                                                                                                        | Evidence                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| M1  | **Border radii are inconsistent**: `rounded-md`, `-lg`, `-2xl`, `-full`, `[10px]`, `[0.625rem]`, `[2px]`. Auth panels use `rounded-2xl` with an icon circle; cards use `rounded-lg`.                           | grep                                                    |
| M2  | **Landing page uses template patterns**: three-column numbered "How it works" with hexagon numerals, a highlighted-underline headline, and an "Example" results card where every row repeats an "EXAMPLE" tag. | `app/page.tsx`                                          |
| M3  | **Three link styles in one row**: "View job" (bold, gold underline, arrow), "Apply on the employer's site" (semibold, underline, icon), and the outlined Save button. The primary action isn't obvious.        | `JobRow.tsx`                                            |
| M4  | **Job description is a wall of text**: provider headings ("About the role", "What you'll do") and "- " bullets render as plain paragraphs.                                                                     | `/jobs/[id]`                                            |
| M5  | **Provenance on every row** ("Source: Ashby · First seen … · Last checked …") repeats what the status line at the top already says.                                                                            | `JobRow.tsx`                                            |
| M6  | **Vague or mismatched labels**: header "Get started" (goes to onboarding), "Start a search" vs nav "New search" vs page "Find your next role"; "Tips"; "What you control".                                     | `SiteHeader.tsx`, `app/page.tsx`, `app/search/page.tsx` |
| M7  | **Current nav item triple-emphasised**: background + bold + inset underline.                                                                                                                                   | `SiteHeader.tsx`                                        |

### Low

| #   | Problem                                                                               |
| --- | ------------------------------------------------------------------------------------- |
| L1  | Light mode only; acceptable, but say so in the tokens (no half-finished dark styles). |
| L2  | Salaries, counts and dates don't use tabular numerals.                                |
| L3  | A 404 for a static resource on every page in dev (Next.js "1 issue" badge).           |
| L4  | `ExampleTag` duplicates `Badge` with its own colours.                                 |

### What is already good (keep it)

AA contrast checks in `design-tokens.test.ts`, the visible focus ring, 44 px targets, the skip link, reduced-motion handling, field-linked errors with an error summary on `/search`, the honest "Salary not listed" copy, no gradients-as-branding, no glassmorphism, almost no shadows, no emoji. No horizontal overflow at 375 px on the pages checked.

## 3. AI-pattern checklist

| Pattern                                             | Found?  | Where                                                                                                                                                                       |
| --------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purple/blue gradients, gradient text, glassmorphism | No      | —                                                                                                                                                                           |
| Decorative gradients and floating shapes            | **Yes** | PageHero hill, Hills band                                                                                                                                                   |
| Too many pills and badges                           | **Yes** | badges, reason chips, tokens, filter chips, tick circles                                                                                                                    |
| Three-column feature grid with numbered icons       | **Yes** | landing "How it works"                                                                                                                                                      |
| Oversized headings in functional screens            | **Yes** | 36 px extrabold page titles on `/search`, `/jobs`; 28 px extrabold empty-state headings                                                                                     |
| Illustrations in every empty state                  | **Yes** | `EmptyState`                                                                                                                                                                |
| Marketing copy in the app                           | **Yes** | search tips note; "Three steps, no sign-up wall"                                                                                                                            |
| Redundant explanatory text                          | **Yes** | three "why it fits" signals per row; rail summary + form                                                                                                                    |
| Cards nested in cards                               | Rarely  | landing example card containing highlighted rows                                                                                                                            |
| Unmodified UI-library defaults                      | No      | shadcn primitives are restyled                                                                                                                                              |
| Also present in **my T23 mockups**                  | **Yes** | card per job with 14 px radius, verdict pill plus four badge pills, three stacked rail cards, a lede under every title. These get corrected in Phase 3, not built as drawn. |

## 4. Recommended visual direction: "the scout's report"

BuzzScout is a calm, trustworthy assistant that hands a tired job seeker a short, honest report every morning. It's closer to **Things** (calm and clear) and **Linear** (dense, precise lists) than to a marketing site, with the honey identity kept as a sparing accent.

1. **Lists, not cards.** Jobs are rows in one list separated by hairlines. A card is only for a contained object that stands alone (a dialog, the profile summary).
2. **One accent with a job.** Honey only marks the primary action and where you are. Sage means "suits you", red means "watch out", neutral grey means "unknown". Every status keeps its words, so colour is never the only signal.
3. **Tags, not pills.** Status tags have a 4 px radius and medium weight. Pills (`rounded-full`) stay only for the avatar and removable tokens.
4. **A small type scale** with 400, 500 and 600 weights; 700 is reserved for the wordmark and the landing headline.

   | Token          | Size / line | Use                      |
   | -------------- | ----------- | ------------------------ |
   | `text-meta`    | 13 / 18     | dates, provenance, hints |
   | `text-body`    | 15 / 22     | UI and body              |
   | `text-item`    | 17 / 24     | job titles in lists      |
   | `text-heading` | 20 / 28     | section headings         |
   | `text-page`    | 26 / 32     | page titles              |
   | `text-display` | 44 / 48     | landing headline only    |

   Tabular numerals (`tabular-nums`) for pay, counts and dates.

5. **Two radii**: `--radius-sm` 4 px (tags, inputs' inner elements) and `--radius` 8 px (buttons, inputs, panels, dialogs).
6. **Spacing on the 4 px grid** (Tailwind's default steps only; remove half-steps like `px-4.5`, `py-4.5`, `gap-2.5`).
7. **Decoration earns its place**: the bee mark in the header and auth pages; the hills only once, behind the landing hero. No illustrations in working empty states; a short sentence and one action instead.
8. **Job row anatomy** (≈ 120 px desktop, ≈ 180 px mobile): title (link) and verdict tag on line 1; employer · location · work mode · pay (tabular) on line 2; at most three tags; one "Watch out" line when there is a warning; Save and Not for me as quiet icon-and-text buttons. "View job" and per-row provenance go away (the title is the link; freshness lives in the page status line). Apply moves to the detail page.

## 5. Prioritised improvement plan

Sequencing matters: T23 deletes Signals, Saved searches, Saved, Notifications and Onboarding. **Polishing those pages is wasted work.** Recommended order:

**Phase 2: design system (before T23 UI tickets; no behaviour change)**

1. Tokens in `app/globals.css`: the type scale, weights, `--radius-sm`/`--radius`, status colours (`--ok`, `--ok-ink`, `--warn`, `--warn-ink`, `--neutral`, `--neutral-ink`), and named replacements for the hard-coded hex values. Extend `design-tokens.test.ts` to the new pairs.
2. Primitives: `Badge` → status `Tag` (4 px radius, 500 weight, tones ok/warn/neutral/accent); `Button` weights to 600; `quiet` becomes a real tertiary button, not underlined text; one `TextLink` style; `PageHero` without the gradient and with a smaller title and optional lede; `EmptyState` without the illustration by default; `Card` only where containment is meaningful.
3. Remove `ScoutNote`, `ExampleTag` and the global `Hills` band (move the hills into the landing hero).
4. Update `/design-system` and its axe spec.

**Phase 3: screens, in journey order (built as part of or right after the matching T23 ticket)**

1. Header and avatar menu (T23.14)
2. Job list rows, used by Jobs and Search (T23.11, T23.12)
3. Search: compact criteria bar above results, sort toggles, pagination; no tips rail (T23.12)
4. Job detail: fit table first, "What they're asking for", description with real headings and lists (T23.13)
5. Applications (exists; restyle only)
6. Profile and settings (T23.3)
7. Auth pages: drop `rounded-2xl` panel and icon circle
8. Landing: real top-of-catalogue numbers instead of an "Example" card, no three-column numbered grid; copy "Create account" instead of "Get started"
9. Employers

**Phase 4: QA** at 375, 768, 1024, 1440 and 1920 px; keyboard pass; axe in Playwright; unit, lint, typecheck, build; before/after screenshots per screen.

## 6. Files likely to change

| Area          | Files                                                                                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tokens        | `app/globals.css`, `__tests__/unit/ui/design-tokens.test.ts`                                                                                                                                                                         |
| Primitives    | `components/ui/{badge,button,card,page-hero,empty-state,reason-chips,token,banner,section-row,toast}.tsx`; remove `scout-note.tsx`, `hills.tsx` use in layout, `ExampleTag`                                                          |
| Shell         | `app/layout.tsx`, `app/SiteHeader.tsx`, `app/AccountMenu.tsx`, `app/SiteFooter.tsx`                                                                                                                                                  |
| Jobs          | `components/jobs/{JobRow,JobFacts,FitTable}.tsx`, `app/jobs/page.tsx`, `app/jobs/[jobId]/job-detail-view.tsx`                                                                                                                        |
| Search        | `app/search/page.tsx`, `components/search/*`                                                                                                                                                                                         |
| Other screens | `components/applications/ApplicationTracker.tsx`, `components/settings/*`, `components/auth/{AuthPanel,AuthForm,AuthSuccess,ForgotPasswordForm,ResetPasswordForm}.tsx`, `app/page.tsx`, `components/catalogue/EmployerDirectory.tsx` |
| Reference     | `app/design-system/primitive-gallery.tsx`, `e2e/design-system.spec.ts`, T23 mockups                                                                                                                                                  |

## 7. Decisions for the owner

1. **Sequencing:** do Phase 2 now, then build the T23 pages on the new system, and skip polishing pages T23 removes. (Recommended.)
2. **Keep the honey and bee identity**, applied more sparingly. (Recommended; the alternative is a new palette, which would be change for its own sake.)
3. **Landing hero:** keep one hills illustration there only, or remove decoration entirely.
