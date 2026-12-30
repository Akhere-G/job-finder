# V2 beta readiness record (T11.3–T11.6)

Recorded 22 December 2026 from a local run. Paste the relevant parts into issues #159–#162. Items marked **Owner** need the production accounts or a person with a screen reader.

## T11.3 Privacy notice (#159)

- `/privacy` describes every V2 row of the spec 09 §2 inventory, the session cookie, Google and Resend as processors, contract as the lawful basis, self-service deletion and backups. The controller is BuzzScout with the D30 contact address.
- Tests: `__tests__/unit/privacy-page.test.tsx` (18) and `e2e/auth.spec.ts` (sign-up link opens the notice, which has an account section).
- Owner: confirm the Neon backup window and add it to the backups sentence if you want a number on the page.

## T11.4 Security pass (#160)

- Isolation matrix `__tests__/integration/security/v2-isolation-matrix.test.ts`: 56 tests over 9 routes and 15 route-method rows, all passing. No hole found in any route.
- Pages: `/applications`, `/settings`, `/searches`, `/searches/[searchId]`, `/searches/[searchId]/runs/[runId]`, `/searches/new` and `/onboarding/complete` all call `requireUser`; the detail pages return `notFound()` for another user's ids.
- Log redaction: `summariseLogMessage` now removes links, `Bearer` values and `token=` values as well as emails. Structured loggers write only fixed keys.
- Auth rate limits (D38): covered by `__tests__/integration/auth/rate-limit.test.ts` (passing).
- Gap: no job deletes search runs and matches older than 90 days (D44). Add it before the first run is 90 days old.

## T11.5 Production auth (#161)

Done in the repository:

- `deploy.yml` applies migrations (`MIGRATION_DATABASE_URL`) before the candidate revision exists, runs the sign-up, sign-out, sign-in and delete smoke test on `PRODUCTION_URL` after promotion, and returns traffic to the previous revision if it fails.
- `scripts/smoke-deploy.mjs --account` passed against a local production build with the e2e database and fixture providers.
- Runbook: `docs/implementation/08_Deployment_and_CICD_Plan.md`, "Production auth configuration".

Owner (not done, needs your Google Cloud, Google, Resend, Neon and GitHub accounts):

- [ ] Secrets in Secret Manager; `BETTER_AUTH_URL` and trusted origin set to the public origin.
- [ ] Google consent screen and redirect URI `<origin>/api/auth/callback/google`; one real Google sign-up and sign-in.
- [ ] Resend domain verified; reset and verification emails show SPF, DKIM and DMARC pass.
- [ ] GitHub secret `MIGRATION_DATABASE_URL` and variable `PRODUCTION_URL`.
- [ ] Rollback rehearsed with the new migrations.

## T11.6 Beta readiness (#162)

Local run against a production build and the isolated e2e database.

| Check                                                                        | Result                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run lint`, `typecheck`, `format:check`                                  | pass                                                                                                                                                                                                         |
| Unit tests                                                                   | 64 files, 725 tests pass                                                                                                                                                                                     |
| Integration tests                                                            | 44 files, 594 tests pass                                                                                                                                                                                     |
| `npm run build`                                                              | pass                                                                                                                                                                                                         |
| Playwright, Chromium, all 76 tests including axe at 320 px on the V2 screens | 75 passed, 1 failed in the full run (`auth.spec.ts` sign-up keyboard test, a hydration race under parallel load); the file passes on its own (12 of 12). The race is in an existing test, not in this change |
| Playwright, Firefox                                                          | 73 passed, 3 failed with "Page crashed" in headless Firefox on this machine (delete account, Profile axe, sign-out); not an assertion failure                                                                |
| Playwright, WebKit                                                           | every signed-in journey fails locally: the app sets `Secure` cookies and WebKit does not store them over `http://localhost`, so sign-in never sticks. CI runs Chromium only                                  |
| axe critical violations                                                      | none reported in any run that completed                                                                                                                                                                      |

Not done:

- [ ] **Owner:** screen-reader pass (VoiceOver or NVDA) of onboarding → sign up → second search → save → applications → delete account. The pieces are covered by keyboard and axe e2e specs (`onboarding*`, `auth*`, `saved-searches`, `account-saved-jobs`, `applications-tracker`, `delete-account`) but no chained journey spec exists and no screen reader was used.
- [ ] **Owner:** QA checklist (design 04 §04) on a phone and a tablet, and the cost check (Resend free tier, Neon storage).
- [ ] **Owner:** confirm `/privacy` is live on the production URL after the deploy.
- [ ] The V2 release-blocking conditions in the roadmap depend on the Owner items above, so they are not yet confirmed.
