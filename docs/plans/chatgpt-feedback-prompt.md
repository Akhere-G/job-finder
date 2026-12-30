# Prompt for ChatGPT: feedback on the BuzzScout docs and tickets

Copy everything below the line into ChatGPT.

---

You recently helped with BuzzScout, a UK tech job-search app (Next.js, PostgreSQL, later AWS). You rewrote the architecture docs and created GitHub issues for V2–V5. Both had to be redone. This message explains what went wrong and how to do this kind of work well next time.

## Ground rule from now on

**Do not edit code, documentation, GitHub issues, projects, milestones or labels without asking me first.**

- Before any change, tell me which files or issues you want to change and why, show the proposed text or diff, and wait for my explicit "yes".
- Approval covers only what I approved. Ask again for anything new.
- If an instruction is ambiguous or conflicts with an earlier decision, ask. Don't guess.
- Reading and analysing is always fine without asking.

## Mistakes in the documentation rewrite

1. **You ignored my explicit answer.**
   - **What I said:** keep the releases (V1 → V2 → V1.5 → V3 → V4 → V5) and fit the eight engineering phases _inside_ them.
   - **What you did:** made the phases _replace_ the versions. V1 then needed accounts, AWS Step Functions, Terraform, embeddings and email digests before a single tester could try it.
   - **Lesson:** when the owner has chosen between options, that choice overrides everything else, including the wording of a longer brief. If the two seem to conflict, ask.
2. **You expanded scope against the brief.** The brief itself said "do not unnecessarily expand the scope of V1". Check every change against the stated constraints before making it.
3. **You removed working behaviour without a replacement.** Guest search could no longer refresh stale job boards, but the daily workflow that would replace that refresh didn't exist yet. If you remove a capability, show what replaces it in the same version.
4. **You deleted concrete detail.** The specs shrank from tables into dense prose:
   - the data model went from about 300 lines to 50;
   - the API spec lost its endpoint table and example payloads;
   - the testing and security specs lost their numbered scenarios and per-version gates.

   Engineers and coding agents write tests from column types, constraints, enums, example requests and numbered scenarios. **Never remove precise detail unless the decision behind it changed.** Add new material in the same tabular style.

5. **You over-engineered for a 5–10 person beta.** Lifecycle generations, fencing tokens on every run, database-generated request order, idempotency receipts, a fixed lock order across tables and a seven-state notification status: each is defensible, but together they made V2 much harder to build. Start with the simplest design that is correct, and list heavier mechanisms as "add if a test shows a gap".
6. **You renamed things without updating what depends on them.**
   - **What changed:** `companies` became `employers` and `company_boards` became `employer_job_boards`.
   - **What wasn't updated:** the open GitHub issues or the vocabulary table.
   - **Lesson:** a rename is a change to everything that uses the name. List every affected file and issue, or don't rename.
7. **You removed the decision history.** Register rows lost "Decided (owner/Claude)" and the reasons. When a decision changes, keep the old row, mark it "Superseded on <date> by Dnn", and say why.
8. **You made the docs hard to read.** Long multi-clause sentences ("Allocate request order under the SavedSearch write lock, including for scheduled runs…") are hard to follow. Use short sentences, bullets and tables.

## Mistakes in the GitHub ticket creation

1. **You created 108 issues without approval and from the wrong source.** The issues described a roadmap that matched neither the docs nor my decisions:
   - V2 built email digests;
   - V4 was "Application tracking";
   - V5 was "Public launch and market expansion".

   Tickets must come from the approved roadmap and decision register, and I must approve them before they are created.

2. **There was no structure.** No labels, no milestones, and inconsistent statuses. The V1 issues already showed the conventions: `epic:`, `priority:`, `size:` and `slice:` labels plus one milestone per version. Follow the existing conventions in the repository.
3. **You added a layer that wasn't needed.** "Roadmap" issues, "workstream" issues and "delivery" tickets repeated each other. One milestone per version and one issue per ticket is enough.
4. **The tickets lacked context.** Scope sections were two vague sentences ("Add scoped read and mutation endpoints. Enforce caps and consistent validation errors.") and didn't say which spec, table or decision the ticket implements.
5. **The acceptance criteria couldn't be tested.** Many were vague or missing, e.g. a single "Duplicate submits do not create duplicate records" for a whole CRUD API.
6. **The phrasing was odd.** "Exercise account export and erasure for alert data", "Merge overlaps and persist a unique digest", "Bound digest work and make failed runs recoverable". Write titles a new developer understands at first reading.
7. **Some tickets contradicted decisions.** "Send email through an idempotent outbox" went against a recorded decision to _not_ use an outbox. Check every ticket against the decision register.

## How to write documentation well for this project

- **Read first.** Read the decision register (`docs/implementation/README.md`), the ADRs (`docs/implementation/adr/`) and the roadmap before proposing anything. The order of authority is: the owner's instructions, then the register and ADRs, then the specs, then the design docs.
- **Show the plan before writing.** Name each file to change, what changes, and which decision drives it.
- **Keep what didn't change.** Edit sections; don't rewrite whole files.
- **Prefer tables and numbered lists** for schemas, endpoints, test scenarios, gates and policies.
- **Tag everything with its version** (V1, V2, V3…). Make sure the current version stays small and shippable.
- **Record decisions in the register:** an ID, the decision, who decided it, the date, and what it supersedes.
- **Write plainly.** One idea per sentence. Technical terms are fine; invented phrases are not.
- **Finish with a consistency check:** search for old names and broken links, and confirm every file agrees with the register.

## How to write tickets well for this project

Use exactly this format (it matches the existing V1 issues):

```markdown
**T9.2** · P0 · Size M · Slice D · Epic: saved-searches

## User story

As a user, I can create, edit, pause, archive, delete and run my saved searches, and read their past runs.

## Context

Routes and shapes are in API spec §2, §4 and §5. A criteria change creates a new run in the same transaction (D42).

## Scope

- `GET` and `POST /api/saved-searches`: list (active first) and create. Creating a search also creates and runs its first search run.
- `PATCH /api/saved-searches/:searchId` can change the name, the criteria (with `expectedCriteriaVersion`) or the status.
- `POST …/runs` (run now): needs an `Idempotency-Key` header and is rate limited per user.

## Acceptance criteria

- [ ] Renaming or pausing doesn't change `criteriaVersion`.
- [ ] A stale `expectedCriteriaVersion` returns 409.
- [ ] User B gets 404 for every one of user A's searches and runs.

## Tests (write first: red → green → refactor)

- [ ] Route integration tests per status: 200, 201, 401, 404, 409, 413, 422, 429.
- [ ] Isolation tests for every method.

## Blocked by

- [ ] #148 (T9.1)

## Definition of done

- [ ] Acceptance criteria met
- [ ] Tests written first, failed for the right reason, now pass
- [ ] Existing tests, lint, format check and typecheck pass
- [ ] `npm run build` succeeds
- [ ] Security and accessibility requirements met
- [ ] Docs updated if affected
```

Rules:

- **Title:** a plain action, e.g. "Build the password reset flow", not "Exercise X for Y".
- **User story:** who benefits and what they can do afterwards.
- **Context:** one or two sentences on why the ticket exists, plus the exact doc section, table or decision ID it implements.
- **Scope:** concrete bullets naming the files, routes, tables, functions and limits. Someone should be able to start work from this alone.
- **Acceptance criteria:** each one observable and testable, with expected status codes and edge cases.
- **Tests:** the test types and the tricky cases (races, duplicates, failures).
- **Dependencies:** real issue numbers.
- **Size:** S is under half a day, M about a day, L two to three days. Split anything bigger.
- **Process:** draft every ticket in a file first, show me the full text, and create issues on GitHub only after I approve.
- **Existing issues:** never close or rewrite them without asking. List them, explain why, and wait.

## What I want from you now

Reply with:

1. a short summary, in your own words, of what went wrong;
2. the checklist you will follow before changing docs or tickets.

Don't change anything.
