# Search, Profile and job detail polish: plan

Date: 26 Dec 2026. Branch base: `feat/search-roles-from-profile`.

Seven changes, grouped into six slices that can each ship as their own PR. Each slice is TDD (tests first, then code) and ends with lint, typecheck, format check and a production build. CI runs the integration and Playwright suites.

| #   | Slice                                                                   | Size | Touches the database     |
| --- | ----------------------------------------------------------------------- | ---- | ------------------------ |
| A   | Save button shows its state, no message or Undo                         | S    | No                       |
| B   | Sort and page changes show a loading state                              | S    | No                       |
| C   | Profile pay field alignment                                             | XS   | No                       |
| D   | Search form: toggle buttons for work mode and salary, skill suggestions | M    | No                       |
| E   | Willing to relocate: distance becomes a hard filter                     | M    | Yes (one column)         |
| F   | Job detail sections from AI, plus a batch backfill                      | L    | Yes (columns + backfill) |

Suggested order: A, C, B (quick visible fixes), then D, E, F.

---

## A. Save button shows its state (`components/applications/SaveToggle.tsx`)

**Problem.** After a save, the row shows "{title} saved." and Undo next to the button, which squeezes the row (first screenshot).

**Change.**

- Remove the visible message and the Undo button, along with the `undo` state and `undoChange`.
- The button itself shows the state: unsaved is the outline bookmark with "Save"; saved is the filled bookmark with "Saved" on `primary-wash` with the `primary-border` border. It uses `aria-pressed`, and its accessible name stays "Save {title}" so screen readers hear the pressed state.
- Clicking again unsaves. That replaces Undo.
- Keep it optimistic and roll back on failure. Keep a visually hidden `role="status"` that announces "Saved" or "Removed from saved" (WCAG 4.1.3). On failure, show a short visible error ("Couldn't save. Try again.") under the button, and only then.
- Check every caller (`/search` rows, `/jobs` daily rows, job detail) so none of them still reserves space for the message.

**Tests.** Unit (Testing Library): a click shows "Saved" with `aria-pressed=true` and no Undo; a second click returns to "Save"; a failed `PUT` rolls back and shows the error. Update the existing SaveToggle and e2e assertions that look for the message or Undo. That changes those tests on purpose, because the behaviour they check is being removed.

## B. Loading state on sort, fit toggle and pagination

**Problem.** `ResultsToggles` calls `router.push`, and the server runs `runSearch` again (scoring, paging) with no feedback, so the page looks frozen.

**Change.**

- Add a small client `ResultsNavigation` context in `app/search/` that wraps the results card. It holds `useTransition`, and `navigate(href)` calls `startTransition(() => router.push(href, { scroll: false }))`.
- `ResultsToggles` (sort pills and fit toggle) and `ResultsPagination` navigate through it.
- While the navigation is pending:
  - All sort, fit and page controls are `disabled`, with the same look as `Button` disabled.
  - The card body swaps the `RowList` for a `StateBlock` (`ScoutIllustration` mood `searching`, title "Re-sorting your results…") above `SkeletonRows rows={5} trailing`.
  - The card sets `aria-busy`. `SkeletonRows` already has a busy `role=status` and stops its shimmer under reduced motion.
- After the swap, `ResultsFocus` still moves focus to the heading.
- **Follow-up to measure, not fix here.** Sorting re-runs the full search. If it is still slow after this change, profile `runSearch` and consider caching the ranked list per criteria for the request. That would be a separate ticket.

**Tests.** Unit: when the transition is pending, the toggles are disabled and the skeleton and Scout render. Playwright (existing `/search` spec): click "Newest", then the status text updates and the toggles are enabled again.

## C. Profile pay field alignment (`components/profile/ProfileSections.tsx`)

**Problem.** "Minimum pay" has a description and "Per" has none, so the Per select sits higher than the amount input (second screenshot). The Home town field next to them has a description of a different length.

**Change.**

- Render Minimum pay as one `fieldset`: the legend "Minimum pay" and the description "In pounds. Leave blank for any pay.", then one row with the amount `Input` (flex 1) and the period `NativeSelect` (auto width). The select's accessible name is "Pay period" through a visually hidden label.
- Both controls share one baseline. The error stays linked to the amount input.
- Give the two columns `items-start` and matching description lines, so Home town's input lines up with the pay input at `sm` and above. At 320 px the columns stack.
- `ProfileSetup` reuses `ProfileSections`, so it gets the fix too.

**Tests.** Playwright visual check at 1280 px and 320 px. Axe stays clean, and keyboard order is amount → period → home town.

## D. Search form controls (`components/search/SearchCriteriaFields.tsx`)

### D1. Work mode as toggle buttons

- Replace the `SearchSelect` with a single-choice segmented group: **Any**, **Remote**, **Hybrid**, **In office**. The values come from `workModeLabels` (`unspecified` shown as "Any").
- Build it as a `fieldset` with a legend and native radio inputs styled as pills, so arrow keys, form reset and React Hook Form `register` work unchanged. The pills use the same classes as the results pills.
- Add the new primitive `ToggleGroup` to `components/ui/` and to `/design-system`.

### D2. Salary as range toggles

- Replace the free number, period and currency fields with single-choice pills: **Any**, **£30k+**, **£40k+**, **£50k+**, **£60k+**, **£80k+**, **£100k+** (GBP per year, built from a named constant `SALARY_FLOORS`).
- `parseSearchValues` maps the chosen pill to `minSalary` + `salaryPeriod: "year"` + `salaryCurrency: "GBP"`, so the criteria schema and the scorer stay unchanged.
- Old links that carry another amount, a day or hour period, or EUR/USD still parse through `readSearchValues`. The form then shows a pill for that amount, labelled for example "£450+/day (from your link)", so nothing is lost silently.
- Remove the conditional salary sub-fields and their prefill paths (CLAUDE.md "conditional salary fields" will need updating).

### D3. Skill suggestions

- Add `suggestSkills(query, chosen)` in `lib/domain/skill-suggestions.ts`, built from `SKILL_NAMES` in `skills-dictionary.ts` (matched by word start, ignoring case and existing aliases, chosen skills left out, at most 8). It is the twin of `suggestRoles`.
- Pass `suggest={suggestSkills}` to the skills `TokenInput`. It already has the combobox behaviour: arrows, Enter, Escape, Tab, and `Add "…"` for free text.
- The Profile "Other skills" field and the experience and project skill fields use the same suggestions.

**Tests.** Unit for `suggestSkills` (word start, alias, the limit, chosen skills excluded) and for `parseSearchValues` (each pill → criteria; an old day-rate link → its own pill). Update the existing search form tests for the new controls. Playwright keyboard flow: `/search` → pick Remote with the arrow keys → £50k+ → type "type", choose TypeScript → Search → Edit search keeps the choices. Plus the 320 px axe check.

## E. Willing to relocate

**Rule.** With a home town and a max distance set:

- not willing to relocate: a non-remote job whose nearest known place is beyond max distance (with the existing 10% tolerance) is **removed** from results;
- willing to relocate: today's behaviour, where the job stays and shows the "Far away" warning, which can make it "might not be a fit".

Remote-friendly jobs are never removed. Jobs with no known place (`jobLocationKeys` empty) stay, because we can't show they are far.

**Data.** Migration: `profiles.willing_to_relocate boolean NOT NULL DEFAULT false`. With that default, existing profiles get the hard filter, which matches the rule "hard unless ticked". Add it to `profileDetailsSchema` (optional on `PUT`, default false), `sameProfileDetails`, the `GET` response and `toScoringProfile`. No grant change is needed (same table).

**Scoring and search.**

- `placeV3` gets `willingToRelocate`. When it is false and the job is too far, it returns a new gate `distance_hard` and no badge.
- `runSearch` / `pageResults` drop results that carry `distance_hard` before counting and paging, so `pageCount` and `hiddenCount` stay correct. The status line adds "N jobs further than {miles} miles are hidden" with an Edit profile link.
- Daily match already excludes gated jobs (`dailyMatchEligible`). This keeps it that way.
- Job detail opened directly on a far job still renders and shows the far-away fit row.
- Guests are unchanged, because they have no Profile.

**Form.** A checkbox "I'm willing to relocate" under Max distance, with the hint "Off: we hide jobs further than your max distance. On: we show them with a warning." It is disabled with an explanation when no max distance is set. `/profile/setup` shows it too, and CV import leaves it alone.

**Tests.**

- Unit for `placeV3`: both flag values, remote, unknown place, within tolerance.
- Unit for `pageResults`: hidden jobs are not counted in `pageCount`.
- Integration: `saveProfile` round-trips the flag and raises `version`.
- Route tests: the 422 for a non-boolean value, and the isolation matrix row stays green.
- Playwright: tick and save on `/profile`.

## F. Job detail sections from AI

**Sections on `/jobs/[jobId]`**, in this order, after How it fits you:

1. Responsibilities
2. Requirements (renames "What they're asking for"; uses the existing `requirements` column)
3. Benefits
4. How to apply
5. Values

Each section renders only when it has items, as a `BulletList` of plain text, never HTML. When none of them have items, the page shows the existing "The listing doesn't list requirements." line under Requirements only. About this listing keeps the full description in its accordion.

**Data.** Migration on `job_insights`:

- `responsibilities text[]`, `benefits text[]`, `application_process text[]` and `company_values text[]`, all **nullable**. `NULL` means not extracted yet and `{}` means the advert has none. (`values` is an SQL keyword, hence `company_values`.)
- CHECK constraints: at most 8 items in each column, plus a per-item length cap in the normaliser (160 characters, as `MAX_INSIGHT_REQUIREMENT_LENGTH`).
- `sections_version smallint NOT NULL DEFAULT 0`. The model writes 1. This lets the stage find rows that still need sections without re-reading every advert.
- The rules extractor leaves the new columns `NULL`.

**Model.**

- Extend `insightModelSchema` and `INSIGHT_SYSTEM_PROMPT` with the four lists: short items in the advert's own words, nothing invented, an empty list when the advert says nothing.
- Raise `INSIGHT_MODEL_MAX_TOKENS` from 1,024 to about 2,000.
- `normaliseModelInsights` trims items, removes duplicates and caps them. It also drops items the contact redactor would change (emails and links in "How to apply"). The apply link already lives on the page.
- Invalid output keeps the row as it is (existing rule).

**Daily stage.** `extractJobInsightsStage` also selects rows with `sections_version < 1`, newest first. These still have to be open, non-`non_uk` jobs on active boards with a matching `input_hash`. The conditional write changes from `extractor = 'rules'` to `(extractor = 'rules' OR sections_version < 1)` plus the hash. The daily limit (1,000) and the 12-minute budget stay as they are.

**Backfill in batches.**

- New script `npm run db:backfill-job-sections`. It pages through the same selection in batches of 25, makes one call at a time, and takes `--limit` (default 1,000) and `--dry-run`, which only counts. It stops on the first provider failure and prints JSON `{ scanned, extracted, invalid, remaining }`.
- Run it from the Ops workflow (add the task and pin it in `ops-workflow.test.ts`). The Ops runner then needs AWS credentials for Bedrock, through the existing Google web-identity role or a new least-privilege role allowed `bedrock:InvokeModel` on the Nova Micro ARN only.
- Without the script, the daily stage would still fill the catalogue at 1,000 a day.
- Cost: Nova Micro is about $0.035 per million input tokens. Roughly 3,000 open jobs at about 2,500 tokens each comes to well under $1. The hourly token alarm is shared with CV import, so check its threshold before a large run.

**Loading.** `loadJobFitDetails` returns `sections` (`{ responsibilities, requirements, benefits, applicationProcess, values }`) for everyone, guests included. These are facts about the job and hold no personal data.

**Retention.** Already covered: `job_insights` rows of closed jobs are deleted.

**Tests.**

- Unit: the schema and prompt; normaliser caps, deduplication and link removal; a section component for each of the empty, `NULL` and filled states.
- Integration: the stage picks rows with `sections_version 0`, and the conditional write refuses a changed hash.
- Script dry run on the test database; a migration CHECK test (this one is a complex migration).
- Fake Bedrock HTTP fixtures, as in existing tests.

**Docs.** Update CLAUDE.md (job insights stage, job detail, commands table, Ops tasks) and the runbook.

---

## Decisions for you before building

1. **Salary pills.** Should search drop day rates and other currencies from the form, offering GBP annual floors only and keeping old links readable? The plan assumes yes.
2. **Relocate default.** The plan defaults existing profiles to _not_ willing to relocate, so the hard filter applies from release. The alternative is defaulting to willing, so nothing disappears until people opt out.
3. **Work mode.** Single choice (as today), or several at once like the Profile's `workModes`? The plan assumes single choice.
4. **Backfill credentials.** Should the Ops workflow get AWS access for the batch backfill, or is the daily stage at 1,000 a day enough?
