# Security remediation plan (F-01 to F-10)

Source: [security audit, 26 Dec 2026](../security/2026-12-26-security-audit.md). The items are ordered from quickest and simplest to largest. Each item is one small PR (tests first, per CLAUDE.md), unless it is marked **owner** (a console or settings step that only you can do). Effort is rough working time, excluding CI waits.

| #   | Finding | What                                                                              | Effort                | Owner steps             |
| --- | ------- | --------------------------------------------------------------------------------- | --------------------- | ----------------------- |
| 1   | F-04    | Production database secret moved into a protected GitHub Environment              | 20 min                | Yes, most of it         |
| 2   | F-08    | IPv6 rate-limit key uses the /64 prefix                                           | 30 min                | No                      |
| 3   | F-09a   | Merge the existing runtime-grants branch and confirm the production role          | 30 min                | Confirm role            |
| 4   | F-03    | Pin actions by SHA, add Dependabot, keep install scripts out of credentialed jobs | 1–2 h                 | No                      |
| 5   | F-05    | ~~Require email verification~~ Accepted risk, not fixed (D72, owner, 26 Dec 2026) | —                     | No                      |
| 6   | F-06    | Security headers now, CSP in report-only mode                                     | 2 h (+ CSP follow-up) | Check live headers      |
| 7   | F-07    | Per-account sign-in limit and a breached-password check                           | 2–3 h                 | No                      |
| 8   | F-01    | Plan role narrowed with explicit secret-read denies                               | 2–3 h                 | Bootstrap apply         |
| 9   | F-02    | Permissions boundary on roles the apply role creates                              | 3–4 h                 | Bootstrap apply         |
| 10  | F-09b   | Separate database role for the workflow Lambdas                                   | 3 h                   | Create role, update SSM |
| 11  | F-10    | Cloud Run and Google Cloud IAM captured in code, with `max-instances` set         | 1 day                 | Yes (imports, review)   |

F-09 is split. Merging the existing branch is quick, but giving the Lambdas their own role is not.

---

## 1. F-04 — Protected environment for `MIGRATION_DATABASE_URL`

**Order matters.** Repository secrets stay visible to every job even after an environment exists, so the old secret must be deleted last.

1. **Owner:** in GitHub, go to Settings → Environments → New environment `production`. Set Deployment branches and tags to "Selected: `main`". Add yourself as a required reviewer. That reviewer setting gates every job in the environment, including deploy, so if it's too much friction, create a second environment `production-ops` with the reviewer and leave `production` branch-restricted only.
2. **Owner:** add `MIGRATION_DATABASE_URL` as an environment secret, with the same value.
3. **PR:** add `environment: production` to the `deploy` job in `deploy.yml` and the `run` job in `ops.yml` (`production-ops` if you split them). Update `ops-workflow.test.ts` and `deploy-workflow.test.ts` to pin the environment.
4. **Owner, after merge and one green deploy:** delete the repository-level `MIGRATION_DATABASE_URL`.
5. **Verify:** dispatch `ops` from a non-main branch. It must be refused by the branch rule.

Later (part of item 10): a separate least-privilege role for the `refresh` and `backfill` tasks.

## 2. F-08 — IPv6 /64 normalisation

- **Test first** (`__tests__/unit/rate-limit/…`): two addresses in the same /64 produce the same identifier, addresses in different /64s differ, IPv4 is unchanged, and an IPv4-mapped IPv6 address (`::ffff:1.2.3.4`) keys as the IPv4 address. `identifyClient` is not exported today. Either export a small pure helper (for example `clientKey(ip)` in `lib/domain/` or `lib/rate-limit/client-key.ts`) or test through `checkSearchRateLimit` with the mocked Upstash.
- **Change:** in `lib/rate-limit/index.ts`, `readClientIp` expands the IPv6 address and keeps the first four hextets, with a named constant `IPV6_PREFIX_HEXTETS = 4`.
- **Docs:** add a line under the CLAUDE.md rate-limit notes.

## 3. F-09a — Merge runtime grants

- Rebase `fix/runtime-db-grants` on main, run its unit tests, and open or merge its PR. It adds `db/runtime-grants.ts`, `npm run db:grants` and the deploy step.
- **Owner:** run `SELECT current_user;` through the production web service (or check the Cloud Run `DATABASE_URL` user) and confirm it is `buzzscout_runtime`, not the Neon owner. If it is the owner, create the role in Neon, run `db:grants`, then switch the Cloud Run secret.
- **Owner:** check that `RUNTIME_DATABASE_ROLE` is set wherever the branch expects it (repository variable or deploy env).

## 4. F-03 — CI supply chain

1. Replace every `uses: x@vN` in `ci.yml` and `terraform.yml` with `x@<sha> # vN`, reusing the SHAs already in `deploy.yml` and `ops.yml` for `checkout` and `setup-node`. Look up the rest with `gh api repos/<owner>/<repo>/git/ref/tags/<tag>`. Peel annotated tags to their commit.
2. Add `.github/dependabot.yml`: weekly for `github-actions` and `npm`, plus `docker` for the Dockerfile base image. Group minor and patch updates so they don't flood PRs.
3. Credentialed jobs:
   - **`terraform.yml` plan/apply:** split into a `build-workers` job (no `id-token`; runs `npm ci` and `build:workers`, uploads `dist/workers/*.zip` with `actions/upload-artifact`) and the plan/apply job (`id-token: write`; downloads the artifact; never runs `npm`). This works because worker bundles are self-contained zips.
   - **`deploy.yml`:** the `npm ci` there is for migrations and the Playwright smoke check. Move `id-token: write` from workflow level to the job, and try `npm ci --ignore-scripts`. Drizzle Kit and tsx need no install scripts, and Playwright browsers come from `npx playwright install`. If anything breaks, fall back to splitting the job.
4. Add a unit test in `__tests__/unit/infrastructure/` that fails on any `uses:` without a 40-character SHA. The repository already tests workflows this way.
5. Optional: add `actionlint`/`zizmor` as a CI step.

## 5. F-05 — Same sign-up response for every address

> **Decision (26 Dec 2026):** not implemented. The owner keeps sign-in before verification and accepts sign-up enumeration as a known risk (D72). The steps below stay as the plan if that changes.

- **Tests first:**
  - Integration (auth harness): sign-up with an existing address and with a new one return the same status and the same response body. Sign-in before verification is refused with `EMAIL_NOT_VERIFIED`. The existing owner gets an email through `onExistingUserSignUp`.
  - Component: after submit, `AuthForm` shows "Check your email" in every case.
- **Change:**
  - In `lib/auth/create-auth.ts`, set `emailAndPassword.requireEmailVerification: true` and add `onExistingUserSignUp`, which sends a short "someone tried to sign up with your address, sign in or reset your password" email. Add the template in `lib/email/templates.ts` and send it in the background, as the other account emails do.
  - Set `emailVerification.autoSignInAfterVerification: true`, so the verify link lands the person signed in and the `authRedirectPath` flow (Profile setup) still works.
- **UI:** sign-up success shows a "Check your email" panel instead of redirecting. Sign-in maps `EMAIL_NOT_VERIFIED` to copy with a "send the link again" action. Better Auth has `sendVerificationEmail`, and it needs the auth rate limit.
- **e2e:** update `e2e/auth-journeys.spec.ts` to follow the verification link from the outbox (`linkIn(email)`).
- **Watch:** existing unverified production accounts can no longer sign in until they verify. This hardly matters before launch, but say so in the PR.

## 6. F-06 — Security headers

- **Test first:** a unit test on an exported `SECURITY_HEADERS` constant (in `next.config.ts` or `lib/http/security-headers.ts`), plus a Playwright check that `/` and `/api/profile` carry the headers.
- **Change:** in `next.config.ts`, add `poweredByHeader: false` and an `async headers()` for `/:path*`:
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`. Keep the stricter per-page `no-referrer` on reset-password.
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
  - `X-Frame-Options: DENY`
  - `Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com; object-src 'none'`
- **Follow-up (separate PR):** enforce the CSP. A nonce-based `script-src` makes pages dynamic, which works against `cacheComponents` and partial prefetching. Measure first. A pragmatic enforced policy keeps `'unsafe-inline'` for scripts and still gets `frame-ancestors`, `object-src`, `base-uri` and `form-action`.
- **Owner:** after deploy, run `curl -sI` against production to confirm Cloud Run passes the headers through.

## 7. F-07 — Password guessing

> **Status (26 Dec 2026):** the per-account limit is done in PR #382. The breached-password check (`haveIBeenPwned`) is not done, by the owner's decision (D73).

- **Tests first:**
  - The 11th `sign-in/email` for one address within 15 minutes from different IPs gets `429`, with `Retry-After`.
  - `request-password-reset` is limited the same way.
  - A known breached password (mock the HIBP range API at the HTTP boundary) is refused on sign-up and reset.
- **Change:**
  - In `lib/rate-limit/index.ts`, add `authAccountWindow`: `fixedWindow(10, "15 m")`, prefix `buzzscout:auth:account`, keyed by `hashIdentifier(normalisedEmail)`. Add a named constant in `parse-config.ts`.
  - In `refuseAuthRequest`, for `POST /api/auth/sign-in/email` and `/request-password-reset`, read the body's `email`. Because the body stream is consumed, reuse the bytes from `limitAuthBody`: reorder so the body is read once, then both checks run on the buffered copy. Fail closed (`503`), like the IP auth limit.
  - Enable Better Auth's `haveIBeenPwned` plugin, which uses the k-anonymity API (only a 5-character hash prefix leaves the server). Add a timeout and decide failure behaviour: fail open with a log line is the usual choice. List the HIBP API in the privacy notice as a lookup that sends no personal data.
  - Optional: raise `minPasswordLength` to 10–12 and update the sign-up hint copy.
- **Watch:** the account key also slows down an attacker trying to lock out a victim. 10 per 15 minutes is mild, but mention it.

## 8. F-01 — Narrow the plan role

- **Approach:** keep `ReadOnlyAccess` for now (Terraform refresh needs wide `Describe`/`List`/`Get` access), and add an explicit deny policy. This is much less likely to break `plan` than writing an allow-list from scratch.
- **Change (`infrastructure/terraform/bootstrap/plan-role-permissions.tf`):** add an `aws_iam_role_policy` "deny-secret-reads" with `Effect: Deny` on:
  - `ssm:GetParameter`, `ssm:GetParameters`, `ssm:GetParametersByPath`, `ssm:GetParameterHistory`
  - `kms:Decrypt`
  - `secretsmanager:GetSecretValue`
  - `lambda:GetFunction`. This is the code download URL. Terraform refresh calls `GetFunction` for `aws_lambda_function`, so **test this one**. If plan fails, drop it from the deny and accept the risk: the code holds no secrets.
  - `logs:GetLogEvents`, `logs:FilterLogEvents`, `logs:StartQuery`, `logs:GetQueryResults`
  - `s3:GetObject` with `NotResource` set to the state bucket objects
  - `sqs:ReceiveMessage`
- **Test:** add a case to `bootstrap/tests` asserting the deny statement exists and covers SSM, KMS and log reads.
- **Owner:** apply the bootstrap root by hand (`terraform apply` in `infrastructure/terraform/bootstrap` with your admin credentials). Then open a throwaway PR to confirm `Plan Terraform` still passes. From that PR, also confirm that a step running `aws ssm get-parameter --with-decryption` is refused (remove the step before merging).
- **Optional follow-up:** a customer-managed KMS key for the SSM parameters, with a key policy that names only the worker and workflow roles.

## 9. F-02 — Permissions boundary for created roles

- **Change, bootstrap:**
  - Create `aws_iam_policy.workload_boundary` (`buzzscout-production-workload-boundary`). It allows only what workloads use: `logs:*` on `buzzscout-*` log groups, `ssm:GetParameters` on `/buzzscout/production/*`, `bedrock:InvokeModel` on the three model ARNs, `sqs:SendMessage/ReceiveMessage/DeleteMessage/GetQueueAttributes` on `buzzscout-*` queues, `lambda:InvokeFunction` and `states:StartExecution` on `buzzscout-*`, plus the Step Functions log-delivery actions.
  - In `apply-role-permissions.tf`:
    - Add `Condition: { StringEquals: { "iam:PermissionsBoundary": <boundary ARN> } }` to `iam:CreateRole`, `iam:PutRolePermissionsBoundary`, `iam:PutRolePolicy` and `iam:AttachRolePolicy`. `PutRolePolicy` needs the condition in a separate statement, since its condition key applies to the role's existing boundary.
    - Deny `iam:DeleteRolePermissionsBoundary` and any change to the boundary policy itself (`iam:CreatePolicyVersion`, `iam:DeletePolicy`, `iam:SetDefaultPolicyVersion` on that ARN).
    - Narrow `ssm:*` to `ssm:DescribeParameters` and `ssm:ListTagsForResource`. Terraform manages no parameters.
  - Output the boundary ARN.
- **Change, main root:** pass the boundary ARN as a variable (or derive it from the name) and set `permissions_boundary` on every `aws_iam_role` (workers, workflow tasks, starter, state machine, schedulers, CV extraction).
- **Tests:** tftest asserting every `aws_iam_role` in the main root sets `permissions_boundary`, plus a bootstrap test for the condition.
- **Rollout order (owner):**
  1. Apply bootstrap, which creates the boundary but doesn't require it yet. Do this as a first PR, with the conditions left out.
  2. Merge the main-root change, so apply attaches the boundary to existing roles.
  3. Second bootstrap PR that adds the conditions and denies; apply it by hand.
  4. Confirm the next main apply is a no-op.

## 10. F-09b — Separate role for workflow Lambdas

- **Change:**
  - Add a `WORKER_TABLE_GRANTS` map beside `RUNTIME_TABLE_GRANTS`. Catalogue tables get DML; `job_insights` and embeddings get DML; `match_runs`, `daily_matches`, `notifications`, `notification_jobs` and `notification_deliveries` get DML; `profiles`, `profile_experiences` and `users` get read-only, except that embedding columns are written on `profiles`. Check every query in `lib/workflow`, `lib/matching`, `lib/notifications` and `lib/retention` before finalising.
  - Retention deletes from `jobs` (text), `search_runs`, notifications, `daily_matches` and `match_runs`, so it either needs those `DELETE` grants or its own role.
  - Extend `db:grants` to apply both maps, with the role names from variables.
  - A unit test that every table has an entry in both maps.
- **Owner:** create `buzzscout_worker` in Neon, run grants, put its URL in `/buzzscout/production/workflow/DATABASE_URL` and the `notification`/`retention` paths, then watch one daily run.

## 11. F-10 — Google Cloud in code

- **Discovery (owner + me):**
  - `gcloud run services describe buzzscout --region europe-west1 --format=yaml`
  - `gcloud iam service-accounts list`
  - `gcloud projects get-iam-policy <project>`
  - `gcloud iam workload-identity-pools providers describe …`
  - `gcloud artifacts repositories describe buzzscout --location europe-west1`
  - Where secrets come from: Secret Manager or env vars.
- **Quick wins (no Terraform yet), owner:**
  - `gcloud run services update buzzscout --max-instances=4 --region europe-west1`
  - Confirm the WIF provider has `attribute_condition = "assertion.repository_id == '1467976951' && assertion.ref == 'refs/heads/main'"`.
  - Move any plain env secrets to Secret Manager (`--update-secrets`).
  - Add a GCP billing budget.
- **Terraform:**
  - Create a new root `infrastructure/terraform/gcp` with the `google` provider ~> 7, a GCS state bucket (versioned, uniform access), and `import` blocks for the existing service, the service accounts, the IAM bindings, the WIF pool and provider, and the Artifact Registry repository (with a cleanup policy).
  - Leave the service's `image` and traffic outside Terraform (`lifecycle { ignore_changes = [template[0].containers[0].image, traffic] }`), because the deploy workflow owns them.
  - tftests for `max_instance_count`, the WIF condition and no project-level roles on the runtime SA.
  - CI: a `gcp` plan job with its own read-only WIF identity. Same lessons as F-01: no secret-read permissions.
- **Watch:** this is the biggest item and touches live resources. Every import should give an empty plan before any change is made.

---

## Dependencies

- Item 4 (F-03) before item 8 (F-01) and item 9 (F-02), so the jobs that hold those roles stop running install scripts first.
- Item 3 (F-09a) before item 10 (F-09b).
- Item 1 (F-04) is fully independent and can be done today.
- Items 2, 5, 6 and 7 are app-only and independent of each other.

## Out of scope here

The low and informational findings (F-11 to F-15), MFA, data export and the incident runbook.

## Status — 26 Dec 2026

### Done (merged and deployed)

| Finding              | PR             | Notes                                                                                                                                                          |
| -------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-08                 | #378           | IPv6 keyed by /64, IPv4-mapped by IPv4                                                                                                                         |
| F-03                 | #380           | Actions pinned by SHA, Dependabot, `build-workers` job without credentials, `npm ci --ignore-scripts` in Deploy and Ops. The first deploy's migrations passed. |
| F-06                 | #381           | Headers confirmed on production with `curl -sI`; CSP is report-only                                                                                            |
| F-07 (account limit) | #382           | 10 sign-in or reset attempts per 15 minutes per address                                                                                                        |
| F-09a                | #370 (earlier) | Production `DATABASE_URL` (secret `buzzscout-database-url`) connects as `buzzscout_runtime` (owner check)                                                      |

### Decided, not fixed

- F-05 sign-up enumeration: accepted risk (D72). F-15c stays open with it.
- F-07 breached-password check: not done (D73).

### Unfinished, each needs an owner step

1. **F-04:** owner creates the GitHub Environment `production` with `MIGRATION_DATABASE_URL` (and, ideally, deployment branch `main` only). Then a PR adds `environment: production` to the Deploy job and the Ops `run` job. After it merges, delete the repository-level secret.
2. **F-01:** PR with an explicit deny policy on the bootstrap plan role (section 8). Owner applies the bootstrap root by hand. Test `lambda:GetFunction` in plan first.
3. **F-02:** permissions boundary for roles the apply role creates (section 9). Two staged bootstrap applies by the owner.
4. **F-09b:** `buzzscout_worker` role and `WORKER_TABLE_GRANTS`. Owner creates the role's password and SSM parameter.
5. **F-10:** owner runs the gcloud quick wins (`--max-instances`, a Workload Identity `attribute_condition`, a budget), then a later `infrastructure/terraform/gcp` root.
6. **CSP enforcement:** once the production console shows no `[Report Only]` violations, switch to an enforced `Content-Security-Policy` (keep `'unsafe-inline'` unless nonces are measured against `cacheComponents`).

### Dependabot PRs left open (26 Dec)

- Merged: #390 (gitleaks-action v3), #391 (npm minor/patch group).
- #388 `actions/setup-node` v7: unit tests failed in `check-in-popup` ("asks about one job at a time…"), most likely flaky. Rerun, then merge if green.
- #392 vitest 5, #393 jsdom 31, #394 eslint 10: major updates that were green before #391 merged. Dependabot will rebase them. Review each changelog, and merge only when green after the rebase.
- #395 `@types/node` 26: don't merge while the runtime is Node 24. Close it and add a Dependabot `ignore` for `@types/node` majors above 24.
- #396 is a feature PR from another session, not part of this work.
