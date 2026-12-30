# Search roles separate from Profile experience — plan

## Goal

- The search form asks only for the **roles the person is looking for** (a list of titles). It has no years field.
- When a signed-in person with a Profile submits, ranking uses their **Profile experience**: each past job's title and dated months, which give years per role. The search roles never carry it.
- A person can search for any roles, including ones they have never held. Their experience still decides the level and years fit.

## Current state (26 Dec 2026)

| Piece                                                                 | What it does today                                                                            | Problem                                                                                                   |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `lib/search/criteria.ts` `roleSchema`                                 | `{ title, yearsExperience? }` per role                                                        | Years belong to the search, not the person                                                                |
| `components/search/RoleRows.tsx`                                      | One row per role: title + "Years of experience for role N"                                    | Mixes "what I want" with "what I've done"                                                                 |
| `lib/search/search-query.ts`                                          | `SearchRoleValues { title, years }`, URL `roles` + `roleYears` (and legacy `yearsExperience`) | Years travel in the URL                                                                                   |
| `lib/search/profile-search.ts` `profileSearchValues`                  | Prefills roles from `targetRoles` with `years: ""`                                            | OK, but it implies years can be typed                                                                     |
| `toSearchScoringProfile`                                              | Profile experiences + search roles as `targetRoles` → `assessJobV3`                           | Already the right shape: experience comes from the Profile, read on the server                            |
| `assessJobV3` → `roleYears(experiences, searchedRole)`                | Years = months of experience whose title matches the **searched** role                        | Searching a role you've never held gives 0 years, so senior people get "too senior" or junior-level reads |
| `searchAndRankJobs` (rules v1.1) and `explain-fit.ts` `experienceRow` | Use `criteria.roles[].yearsExperience` for candidate ranking and the guest fit table          | Must stop reading search years                                                                            |

The Profile is read on the server by `loadSearchProfileAction` (`getUser` → `readProfileDetails`). It is never sent from the browser. Keep it that way. "Sent with the search" means the server joins it to the submitted criteria. The client never posts experience (no trusting client data).

## Plan

### 1. Criteria: roles are titles only

- `roleSchema` → `title` only (keep `strictObject` so old `yearsExperience` input is rejected at the API boundary), or change `roles` to `string[]`. **Recommend** keeping `{ title }` objects: less churn in `canonicalise-criteria`, `to-search-criteria`, `merge-roles` and embedding text.
- Update `MAX_ROLES` copy only if the limit changes.
- Tests first: `criteria.test.ts` (years rejected), `criteria-to-search-values.test.ts`.

### 2. URL and form values

- `SearchRoleValues` → `{ title }`. `readSearchValues` ignores `roleYears` and the legacy `yearsExperience` (old links still load, years dropped silently). `criteriaToQuery` stops writing `roleYears`.
- Tests: an old URL with `roleYears` still parses, and the years are gone.

### 3. Role suggestions (autocomplete)

- **List:** new pure module `lib/domain/role-suggestions.ts` with about 40–60 display titles, each tagged with its `RoleFamilyId`: Frontend Engineer, Backend Engineer, Full Stack Engineer, Software Engineer, Mobile Engineer, iOS Engineer, Android Engineer, Data Engineer, Data Scientist, Data Analyst, Machine Learning Engineer, AI Engineer, DevOps Engineer, Platform Engineer, Site Reliability Engineer, Cloud Engineer, Security Engineer, QA Engineer, Test Automation Engineer, Product Manager, Product Designer, UX Designer, UI Designer, IT Support Engineer, Engineering Manager, Solutions Architect and so on. A unit test checks that every title matches its own family through `matchRoleTitle`, so a suggestion always ranks the way it reads. The existing `ROLE_FAMILIES` synonyms are fragments ("back-end", "server-side"), not titles to show, so this list is separate. `ROLE_FAMILIES` gains a family only where a suggestion needs one (for example `management`), and that goes in its own commit because it changes ranking.
- **Matching:** `suggestRoles(query, chosen)` is pure. It matches case-insensitively at the start of any word ("end" finds Frontend and Backend, "sre" finds Site Reliability Engineer through an `aliases` field), leaves out roles already chosen, puts prefix matches first and returns at most 8. There's no network call: the list ships with the form, about 2 KB.
- **Component:** extend `components/search/TokenInput.tsx` with an optional `suggestions` prop so it becomes a WAI-ARIA 1.2 combobox (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, a `listbox` of `option`s):
  - Typing opens the list. ↑/↓ move through the options, Enter or a click adds the highlighted option as a token, Escape closes the list, and Tab closes it without adding anything.
  - The input stays open after a selection, so the person can pick several roles in a row.
  - **Your own role:** the last option is always `Add "{typed text}"` when no suggestion matches exactly. Enter with nothing highlighted adds the typed text, as today, so free text always works.
  - A `role="status"` announces "N suggestions" (debounced), and the existing role limit message still applies ("1 role left.", list disabled at 5).
  - 44 px option rows, works at 320 px, no motion. The list is drawn inside the field and not in a portal, so it never covers the Search button in Tab order.
  - No new dependency: the keyboard model follows `ActionsMenu`, which is already built in-house. A library (Downshift, cmdk) isn't worth a new dependency for one field.
- **Reuse:** the Profile `targetRoles` field (`ProfileSections.tsx`) uses the same `TokenInput`, so passing `suggestions` there keeps searches and Profiles consistent. Recommended, in the same PR.
- **Tests first:** `suggestRoles` unit tests; Testing Library tests for keyboard selection of several roles, custom-role entry, Escape and Tab, and the limit; and a Playwright keyboard flow plus axe at 320 px on `/search` and `/design-system` (add the combobox state there).

### 4. Form UI

- Replace `RoleRows` with the role combobox above, labelled "Roles you're looking for" (hint: "Choose from the list or type your own. Up to 5."). Token drafts are kept on submit, as with Skills. Keep field-linked errors and the `ErrorSummary` ids (`roleProblems` simplified).
- For a signed-in person with a Profile, add a short read-only line under Roles: "We'll match on your experience: Senior Software Engineer · 6 years, …" with an "Edit profile" link (`deriveExperience` already gives years per role). With no Profile: "Add your experience to your profile for better matches" → `/profile/setup`. Guests: nothing, or the sign-up prompt.
- Keep "Reset to my profile", which resets the roles to `targetRoles`.
- Run ui-consistency finding-patterns before building this (Token, FormField, the PageCard row).

### 5. Ranking uses Profile experience

- `assessJobV3` years: keep `roleYears` for the matched role, but **fall back** when the person has no experience matching that role (decision A below). Proposed: no matching experience → `totalYears`, with a watch-out of "No experience as {role} on your profile" rather than a seniority gate.
- `searchAndRankJobs` / rules v1.1 and v2 `seniority-fit`: there are no search years now. With a Profile, pass derived years per role into the candidate ranking (`roleYears` per search role, fallback as above) so the candidate pool isn't chosen blind. Without one, the seniority row is skipped (already the case when `years === undefined`).
- `explain-fit.ts` `experienceRow`: take years from a parameter (Profile-derived) instead of `criteria.roles`. Job detail already uses `explainFitV3` with the Profile.
- Tests: rules-v3 unit (role never held, fallback), search-service integration (Profile years change ranking; guest unchanged).

### 6. Other users of role years

- `lib/embeddings/embedding-text.ts` `buildSearchEmbeddingText` and `canonicalise-criteria.ts`: drop years.
- `lib/domain/merge-roles.ts`, `to-search-criteria.ts`: drop years where they feed search criteria. CV import → Profile (`applyCvSuggestion`) is separate and keeps its own years.
- `__tests__/fixtures/ranking-evaluation/searches.json`: strip years and rerun the evaluation only if the owner wants new numbers.

### 7. Docs and checks

- Update CLAUDE.md "Search page" and "Rules v2/v3" bullets and the domain vocabulary ("Search criteria: roles, …; years come from the Profile").
- Playwright: keyboard `/search` flow with role tokens, the 320 px axe check, signed-in experience line.
- Lint, typecheck, unit tests locally. Integration and e2e run in CI.

## Decisions for the owner

- **A. Role never held.** Decided: use total Profile years, with a watch-out "No experience as {role} on your profile".
- **B. Guests.** Decided: no years for guests.
- **C. Level field.** Decided: remove "Level (optional)" from the form and drop `seniority` from the criteria (old URLs ignore it).
- **E. Suggestions in the Profile.** Decided (owner did not object): yes, same combobox.
- **D. Ticket.** Decided: no ticket; open a PR when ready.

## Order

1 → 2 → 5 (backend, test-first) → 3 (suggestions list and combobox) → 4 (form) → 6 → 7. Two PRs: (a) criteria, URL and ranking from the Profile; (b) role combobox, form and Profile reuse. About 25 files.
