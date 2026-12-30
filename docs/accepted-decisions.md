# Accepted decisions — do not re-flag

The owner has already decided each item below. Reviewers, audits and coding agents should not raise them again as findings. Raise one only when its stated trigger happens, or when the owner asks what is still open. Formal decisions also live in the [decision register](implementation/README.md); this page collects the smaller review calls that have no register entry of their own.

## Schema and data

- **V1 schema deviations from data model §2** (2 Dec 2026, T0.2, #2). No `https:` CHECKs on `employers.website_url` or `jobs.apply_url`, and no regex CHECK on `employer_boards.board_token`. The column stays `jobs.description`, not `description_text`. `text` for `content_hash` and `integer` for `consecutive_failures` are fine. `employer_boards.last_successful_ingest_date` was dropped. **Reason:** too strict or not needed for V1. Other §2 gaps should still be flagged.
- **No duplicate-collapse in ATS adapters** (5 Dec 2026, T1.2–T1.4, #6). Adapters do not de-duplicate postings within one response, although the ticket listed it. **Reason:** YAGNI; providers are not expected to return duplicates. **Trigger:** a real board returns duplicates, for example a batch upsert fails with "ON CONFLICT DO UPDATE command cannot affect row a second time".

## Testing

- **No migration tests unless the migration is complex** (4 Dec 2026, T0.2). The integration `globalSetup` rebuilds the `_test` database from the migrations once per run, which covers "migrates from empty". **Reason:** routine migration tests are noise.
- **Isolation by `TRUNCATE`, not transaction rollback** (4 Dec 2026). **Reason:** pooled connections, error tests and concurrency tests need real commits.
- **Test rows come from `@praha/drizzle-factory`** (4 Dec 2026). **Reason:** it is Drizzle-aware and supports drizzle-orm 1.0 rc. Its `create` returns the inserted values, so tests read rows back with `testDb.query`.
- **Lean behaviour tests** (5 Dec 2026, repeated 24 Dec 2026). Tests cover behaviour our code owns, once each. Don't ask for tests of library behaviour (such as Zod rejecting a bad URL), trivial boundary cases, negative guards that aren't the behaviour being changed, mock-call assertions on thin wrappers, or checks of static copy and markup structure. **Reason:** extra tests clutter the suite and add no confidence in our code.

## Security

- **Sign-up email enumeration accepted** (26 Dec 2026, audit F-05, D72). Sign-in before email verification stays, and `POST /sign-up/email` may reveal whether an address has an account. F-15c (pre-registering someone's address blocks their Google sign-in) stays open with it. **Reason:** the only real fix, `requireEmailVerification`, would block the first sign-in, and the MVP has no "resend verification email". **Trigger:** revisit before public launch.
- **No breached-password check** (26 Dec 2026, D73). **Reason:** owner decision in the security remediation plan.
- **Gitleaks hits on test placeholders are false positives** (24 Dec 2026). Don't change code or rewrite branch history to satisfy the scanner; report it in one line and continue. **Reason:** the placeholders are not secrets, and appeasing the tool wastes time.

## Product defaults

- **Features default to their target behaviour** (24 Dec 2026). There are no real users until the app is finished, so don't ask for "off by default until measured" rollouts (for example, hybrid ranking defaults on). Keep a fallback switch, but default it to the target. **Reason:** no one is affected by a behaviour change before launch.

## Deferred, not rejected

These were left for later on 4 Dec 2026 (T0.2 review). Don't fix them unasked.

- **`_test` guard on socket URLs.** `assertTestDatabaseUrl` checks the URL path, but `pg` reads the database from `?db=` on `socket:` URLs, so `socket:/x/pg_test?db=job_finder` passes the guard. A malformed URL also throws an error that carries the password. Suggested fix: allow only `postgres:` and `postgresql:`, rethrow URL errors with a fixed message, and check that `SELECT current_database()` ends in `_test` before dropping anything. **Trigger:** raise it before anything widens what the tests drop.
- **Nits.** The `TRUNCATE` table list in `__tests__/integration/db/index.ts` is kept by hand. Nothing tests the two original indexes. The constraint `salary_max_more_than_min` allows equality, so its name is misleading.
