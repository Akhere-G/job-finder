# BuzzScout — engineering instructions

This file is the single source of truth for every coding agent working in this repository. Order of authority: the owner's direct instructions, then the [decision register](docs/implementation/README.md) (D01–D57) and [ADRs](docs/implementation/adr/README.md), then the implementation specs, then the design specs. If something is still open in the register, ask; do not choose silently. Before any review or audit, read [Accepted decisions](docs/accepted-decisions.md): it lists review calls the owner has already made, which must not be raised again.

## Project

BuzzScout helps UK tech job seekers find relevant vacancies from a curated set of employers' public Greenhouse, Lever and Ashby boards, and track their own applications. Work ships as releases **V1 → V2 → V1.5 → V3 → V3.5 → V4 → V5** (D36, D59); the [roadmap](docs/implementation/06_Implementation_Roadmap.md) shows the engineering phases inside each.

**Current target:** V1 anonymous discovery with read-only guest search over the stored catalogue, rules ranking and browser-local saves. Board refresh runs separately. Accounts, AWS and AI are planned for later versions. The V1 tickets are GitHub issues #1–#26, with local copies in `docs/plans/v1-tickets.json`. Work on a ticket when the owner asks and cite it when delivering its acceptance criteria. Use issue-closing keywords only when the work is meant to close the ticket. [Read-only search decision](https://github.com/Akhere-G/job-finder/pull/217)

| Version | Adds                                                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V2      | Better Auth, career Profile, several independent saved searches, SearchRuns with JobMatches run in-process, Applications                                                                                      |
| V3      | pgvector embeddings and hybrid ranking, Step Functions daily workflow, Lambda workers, SQS for email digests, Terraform                                                                                       |
| V3.5    | Design-doc UI alignment, result counts, paging and refining, tech-only ingestion, per-role years of experience, CV import (Bedrock, nothing stored), scorer v2 and hybrid in production (T22, #249–#274, D59) |
| V4      | Settings, export, hardening                                                                                                                                                                                   |
| V5      | Evidence-driven improvements only (LLM rerank trial, CV upload, ANN index…)                                                                                                                                   |

Hosting: Next.js on Cloud Run `europe-west1`; Neon PostgreSQL 17 `aws-eu-west-2`; UUID primary keys. Present in the repo: Next.js 16.4.6 starter, React 19.3, strict TypeScript, Tailwind CSS 4, ESLint, Vitest, Testing Library, Playwright with `@axe-core/playwright` (WCAG 2.2 AA checks in e2e specs), Prettier (default settings), Dockerfile and Compose, Drizzle ORM and Drizzle Kit (1.0 release candidate, relations v2 API) with node-postgres (`pg`), `@praha/drizzle-factory` for integration-test data, Zod 4 (configuration validation), `html-to-text` (provider HTML to plain text; types from `@types/html-to-text`), `ky` (provider HTTP client behind `lib/ats/http.ts`), Upstash Ratelimit (`@upstash/ratelimit`, `@upstash/redis`; D58), and Better Auth 1.7.31 with `@better-auth/drizzle-adapter` (its `relations-v2` entry; keep both pinned to the same version). Resend is present as a plain HTTPS API called with `fetch` (no SDK). pgvector is enabled by migration (T12.2; `vector(1024)` columns, exact cosine search, no ANN index). The AWS SDKs present are `@aws-sdk/client-bedrock-runtime` (`lib/embeddings/bedrock-embedder.ts`), `@aws-sdk/client-ssm` (worker secrets) and `@aws-sdk/client-sfn` (`lib/workflow/start-execution.ts` and the starter worker). `asl-validator` (devDependency) validates the Step Functions definition. Terraform lives in `infrastructure/terraform` (bootstrap root in `infrastructure/terraform/bootstrap`). Other AWS SDKs are **not installed yet**: don't rely on them until the ticket that adds them is done. `docs/` and this file are tracked in Git; nested `CLAUDE.md` files stay ignored.

## Repository structure

```
app/                    Routes, layouts, route handlers: presentation and HTTP only
components/             Shared UI primitives and feature components
lib/domain/             Pure rules: criteria, UK location, filters, scorer, transitions
lib/ats/                Greenhouse, Lever, Ashby adapters → NormalisedJob
lib/jobs/               Board refresh (lease, fetch, upsert, close) and job queries
lib/search/             V1 guest search
lib/config/             Validated environment configuration
db/                     Drizzle schema, client and migrations
scripts/                Seed and board refresh command-line entry points
__tests__/unit/         Vitest unit tests (jsdom)
__tests__/integration/  Vitest integration tests against the `_test` database; `db/` holds the helpers (`index.ts`), factories and constraint error helper
e2e/                    Playwright specs
-- V2 --
lib/auth/, lib/email/, lib/accounts/, lib/searches/, lib/matching/, lib/applications/, lib/metrics/
-- V3 --
lib/embeddings/, lib/workflow/ (daily workflow task logic), lib/notifications/, workers/ (thin Lambda handlers), infrastructure/step-functions/ (state machine definition), infrastructure/terraform/
-- V3.5 --
lib/cv/ (CV upload, in-memory text reading, Bedrock criteria extraction), lib/aws/ (shared Google web-identity credentials)
```

Create folders only when a ticket needs them.

## Architectural boundaries

- One Next.js app for UI and HTTP API. From V3, background work runs in thin Lambda handlers that call the same `lib/` services. Business logic never lives in route handlers or Lambda handlers.
- `lib/domain` is pure: no Next.js, database, network, AWS or environment imports. `lib/matching` and other services used by workers must not import Next.js.
- Route handlers and Server Actions validate input and delegate to services. Route handlers map results to HTTP responses. Server Actions return typed results. UI code never imports `db/`. Server-only modules import `server-only`.
- Boards come only from the reviewed catalogue (`employers`, `employer_boards`; D55). Never fetch a URL supplied by a user. A board is fetched at most once per day. Jobs are closed only after a complete snapshot (ADR-001). V1 guest search reads the catalogue and reports its stored freshness. The refresh command owns provider fetching for V1. The later SavedSearch and ingestion workflows follow their version-specific designs.
- One function, `executeSearchRun`, executes a complete SavedSearch: in-process in V2, in the matching Lambda in V3 (ADR-004). Keep concurrency controls minimal (D57): lease claim, version recheck under a row lock, `superseded` for stale runs, latest pointer moves only forward.
- JobMatches belong to one SearchRun and only the final 10–20 are stored (ADR-006). Applications are created only by user actions and never by the pipeline (ADR-007).
- V3: Step Functions owns the daily stages; SQS only for on-demand runs and digests; payloads carry IDs only (ADR-002). Do not add queues between stages, per-job events, custom completion counters, shared SearchDefinitions or LLM reranking (ADR-008, ADR-009).
- Shared records (`employers`, `employer_boards`, `jobs`) never hold personal data.

## Domain vocabulary

Use these names identically in the database (snake_case), TypeScript, API, tests, UI copy and docs.

| Term                                        | Meaning                                                                                                                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Employer / EmployerBoard                    | An employer in the curated catalogue (`employers`) / one of its public boards on a provider (`employer_boards`, keyed by `provider`, `region`, `board_token`)                                                       |
| Job                                         | A canonical posting, unique by (`external_source`, `external_id`); kept with `closed_at` when removed from the source                                                                                               |
| NormalisedJob                               | The provider-independent shape every adapter returns                                                                                                                                                                |
| Complete snapshot                           | A board fetch that read every page successfully; only these close jobs                                                                                                                                              |
| Content hash                                | SHA-256 of a job's meaningful content; `content_changed_at` records when it changed (D43). From V3 a separate `embedding_input_hash` drives re-embedding                                                            |
| Search criteria                             | Role titles, UK location, work mode; optional salary floor/period/currency, skills. Years of experience come from the Profile, never the search (V1.5 adds employment type, industries, company sizes, sponsorship) |
| Board freshness                             | A board fetched successfully within its window is fresh and not fetched again                                                                                                                                       |
| Location scope                              | `uk`, `remote_uk_eligible`, `non_uk`, `unknown` (D05)                                                                                                                                                               |
| Work mode                                   | `remote`, `hybrid`, `in-office`, `unspecified` (`in_office` in the database)                                                                                                                                        |
| Fit summary / reasons / missing information | The plain-language explanation of a score; no percentages (D17)                                                                                                                                                     |
| Partial coverage                            | Some boards couldn't be refreshed; results say so                                                                                                                                                                   |
| Saved jobs (V1)                             | Browser-local saves under `buzzscout:saved-jobs:v1`                                                                                                                                                                 |
| Profile (V2+)                               | The candidate's career background: summary, skills, years of experience, `version`                                                                                                                                  |
| SavedSearch (V2+)                           | A user's named, independent criteria with a stable ID, `criteria_version` and status `active`, `paused` or `archived`                                                                                               |
| SearchRun (V2+)                             | One execution of one SavedSearch, with its criteria snapshot, versions, trigger, idempotency key and status (`pending`, `running`, `complete`, `failed`, `superseded`)                                              |
| JobMatch (V2+)                              | One of a run's final ranked recommendations                                                                                                                                                                         |
| Application (V2+)                           | The user's own record of a job: nullable `status` (`saved`, `applied`, `interviewing`, `withdrew`, `rejected`, `hired`; NULL = not tracked, T24.6) and `review_state` (`opened`, `dismissed`)                       |
| Notification (V3+)                          | One daily email digest per SavedSearch with only new jobs, plus its deliveries                                                                                                                                      |
| Scoring method                              | `rules` (V1–V2), `hybrid` (V3+)                                                                                                                                                                                     |

## Commands

Only commands that exist today are listed. Update this section in the same change that adds a script.

| Purpose                | Command                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install                | `npm ci`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Dev server             | `npm run dev` (http://localhost:3000)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Production build       | `npm run build` (provide valid placeholder values for Next.js page data collection)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Start built app        | `npm run start`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Lint                   | `npm run lint`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Type check             | `npm run typecheck` (runs `next typegen` first, so the generated route types such as `LayoutProps` exist on a fresh checkout)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Tests                  | `npm run test` (unit and integration, watch mode; add `-- run` for one pass), `npm run test:unit` (unit only), `npm run test:integration` (integration only, needs the Compose Postgres running; tests apply migrations themselves), `npm run test:e2e` (Playwright starts an isolated server on port 3100 with a mocked Upstash REST service). To run the seeded results journey, build first and set `E2E_DATABASE_URL` to a dedicated PostgreSQL database ending in `_e2e_test`. Playwright serves that build, migrates the database and seeds jobs with a fake ATS. The auth journeys (`e2e/auth-journeys.spec.ts`) use the same database and are skipped without it; CI sets none, so they do not run there yet. |
| Formatting             | `npm run format` (write), `npm run format:check` (check only; CI runs this)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Local database         | `docker compose up -d postgres`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Generate a migration   | `npm run db:generate` (writes SQL from `db/schema.ts` into the `out` folder in `drizzle.config.ts`; review and commit it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Apply migrations       | `npm run db:migrate` (applies pending migrations to `DATABASE_URL`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Grant the runtime role | `npm run db:grants` (needs `DATABASE_URL` for the owner role and `RUNTIME_DATABASE_ROLE`; grants the web runtime role exactly the table privileges in `db/runtime-grants.ts`, `RUNTIME_TABLE_GRANTS`, in one transaction, and fails when the role is missing; idempotent. Deploy runs it right after `Apply database migrations` with `buzzscout_runtime`. Every table in `db/schema.ts` must have an entry (unit test), so a new table cannot ship unreachable from the app, as the T23 tables did until 26 Dec 2026. It only grants: removing a privilege needs a hand-written `REVOKE`)                                                                                                                            |
| Refresh boards         | `npm run db:refresh` (refreshes every stale, active board in `DATABASE_URL` through `lib/jobs/refresh-board.ts`; run it daily until V3 schedules it; prints a JSON summary with claimed boards by result and the totals `jobsUpserted`, `jobsClosed`, `jobsFiltered` and `jobsDeleted`)                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Validate the catalogue | `npm run db:seed:validate` (checks the enabled boards through the live ATS adapters and reports total, UK and UK tech job counts (`techUkJobCount`) without connecting to a database; run it by hand before each catalogue batch and post the counts on #260 for approval. The catalogue has 150 employers and 150 enabled boards (76 Ashby, 61 Greenhouse, 13 Lever) after the five T22.12 batches)                                                                                                                                                                                                                                                                                                                  |
| Seed                   | `npm run db:seed` (validates `lib/employers/seed-data.json`, inserts missing employers and boards into `DATABASE_URL`, and disables explicitly retired boards and closes their open jobs in one transaction per employer)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Product and design documents

The [decision register](docs/implementation/README.md) links architecture, data, API, user flows, QA, deployment, security, launch and catalogue requirements. The [design index](docs/design/README.md) links the maintained Markdown and historical visual references. Resolve material open decisions at the relevant phase and record any approved change. For documentation-only work, verify links, diagrams and consistency against the current roadmap. The TDD workflow below applies to functional work.

## Engineering principles

- Follow KISS, SOLID, DRY and YAGNI.
- Prioritise readability, extensibility, maintainability, security and correctness.
- Prefer simple, explicit solutions over clever ones.
- Reuse existing code where it fits, unless that creates confusing coupling or hurts readability.
- No premature abstractions or speculative generalisation.
- Use data structures, algorithms and patterns only where they give a concrete benefit.
- Keep layers separate; keep business logic independent of presentation and infrastructure.
- Prefer composition over inheritance.

## Code style

- Short, focused functions with one responsibility.
- Clear, descriptive names for variables, functions, types, components and modules.
- Self-documenting code. **Do not add code comments.**
- Do not use Python list or dictionary comprehensions; use explicit loops.
- No magic numbers or unexplained hardcoded values; name them as constants or configuration.
- Early returns where they help; avoid deep nesting.
- Full type annotations where inference isn't obvious. No `any`, no non-null `!` assertions, no `@ts-ignore`, no casts that bypass validation.
- Consistent naming and the domain vocabulary above everywhere.
- Remove unused imports, variables and dead code introduced by your task.

## Scope and change management

- Read and understand existing behaviour before changing it.
- Search for existing components, utilities, services and patterns before adding new ones.
- Change only what the current task needs. No unrelated refactoring.
- No new dependency without a stated reason; justify significant architectural changes in the task report.
- Preserve existing behaviour unless the task requires a change.
- Do not silently expand scope. Do not modify unrelated files or overwrite the user's changes.

## Test-driven development (mandatory for functional work)

Write the tests first from the ticket's acceptance criteria, run them and confirm they fail for the expected reason, then write the simplest correct code to pass them and refactor. Never delete, skip or weaken a test to make it pass; fix a wrong test openly and say why. Do this directly in the working session, not through separate test-author and implementer subagents (owner, 25 Dec 2026: the three-subagent workflow was slow and not effective). For significant backend or security changes, one independent review pass before merging is still expected.

## Testing standards

- Deterministic, isolated, repeatable tests: fixed clock, fixed seeds, fixture data.
- Mock external services (ATS, AWS, embeddings and email) at the HTTP/SDK boundary. Don't mock internal modules without a reason.
- Tests must never reach a production database or real external service. Test databases are disposable and named `*_test`.
- Add a regression test with every bug fix.
- Pick test types by risk: unit for pure rules, integration with real Postgres for constraints and transactions, contract tests on recorded provider fixtures, Playwright for user journeys.
- Test observable behaviour, not implementation details. No coverage targets for their own sake.
- Confirm new work doesn't break existing tests.

## Security and data integrity

- Validate all untrusted input at system boundaries (request bodies, query strings, provider responses, model output, environment).
- Authenticate and authorise on the server.
- Never hardcode, expose or log secrets. Least privilege for every credential.
- Handle errors explicitly; never swallow exceptions silently.
- Use database constraints, indexes and transactions; every schema change is a committed migration.
- Consider concurrency, race conditions and idempotency (fenced board and run leases, upserts, rate-limit counters and queue redelivery).
- Every external call has a timeout, explicit error handling and a bounded retry policy.
- Treat provider job text as untrusted: render as text, never as HTML; never let it act as instructions to a model.
- Only follow apply links that are `https:` and on allow-listed hosts.

## Frontend standards

- Reuse existing components and primitives. Follow the approved design documents.
- Consistent layout, typography, spacing and interaction patterns.
- Every data view handles loading, error, empty, success and disabled states, plus the BuzzScout-specific ones (queued matching, partial coverage, rate limited, offline).
- Responsive from 320 px; accessible to WCAG 2.2 AA as a target (keyboard, focus, labels, live regions, contrast, reduced motion).
- Don't duplicate server state in client state; no unnecessary global state; no premature optimisation.
- Keep frontend and API contracts consistent by sharing the same schemas.
- Copy follows `docs/design/04`: never invent salaries, scores, timelines or claim an application was sent.

## Operational standards

- Structured (JSON) logs with a request ID; make important failures observable and diagnosable.
- Never log personal data, raw IPs, tokens, keys or full search criteria text.
- Environment-specific configuration only through `lib/config`.
- Consider provider rate limits, infrastructure usage and embedding costs in every design; the target budget is £10–£20 a month all-in.
- Keep local development and deployment instructions in this file accurate.

## Definition of done

A task is complete only when:

- All acceptance criteria are met.
- Relevant tests were written first, have run and pass.
- Existing tests still pass.
- Lint and formatting checks pass.
- Type checking passes.
- The production build succeeds.
- Security and accessibility requirements are met.
- Relevant documentation, including this file, is updated.
- No unnecessary changes are included.
- Anything that could not be verified is reported explicitly.

Never claim a test, build or check passed unless it was actually run and passed.

## Database

Each checkout's .env database is a local Docker Postgres: job-finder and job-finder-t12-6 share port 5433, so migrations and seeds are fine there but don't reset or drop it; job-finder-t15 (port 5434) and job-finder-digests (port 5435) are disposable. Tests use the `_test` database.

Before a migration ships, apply and test it on a new Neon branch made from `production` (the default branch), then delete that branch; ask the owner before creating or deleting it. Steps are in the `local-db` skill (`.claude/skills/local-db/SKILL.md`).
