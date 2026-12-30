# BuzzScout security audit — 26 December 2026

Scope: the repository at `feat/search-roles-from-profile` (main is `c1d3414`), including the unmerged branch `origin/fix/runtime-db-grants` where noted. Method: manual review of source, Terraform and GitHub workflows, plus local scans. Nothing was changed, deployed or applied. No production system, AWS account, GCP project, Neon database or model endpoint was contacted.

**Tools run.** `npm audit` (all and `--omit=dev`): 0 vulnerabilities. Pattern-based secret scan of tracked files and history (AWS keys, private keys, Resend/GitHub/Google tokens, Neon URLs with passwords): only test fixtures and placeholders found. **Not run**, because they are not installed locally: Gitleaks (CI runs it), Semgrep, Trivy, Checkov, tfsec, TFLint. `terraform validate`/`plan` were not run (they need provider downloads and AWS credentials).

**Limits.** Google Cloud (Cloud Run, IAM, Artifact Registry, Workload Identity), Neon settings, Upstash, Resend and the GitHub repository settings (branch protection, environments, collaborators) are not in the repository, so they could not be inspected. Findings that depend on them are marked _potential_. This is a technical review, not a legal opinion on UK GDPR compliance.

---

## 1. Executive summary

**Overall posture: good for a pre-launch product, with a few gaps that matter before real users.** The application code is careful: every API route authenticates on the server, checks the `Origin` header, scopes every query by the session user, validates bodies with strict Zod schemas and caps their size. Provider text is rendered as text, apply links are allow-listed, model output is schema-checked and cut to a dictionary, and logs avoid personal data. AWS roles for workloads are tightly scoped and no secrets live in Lambda environment variables or Terraform state.

The most important risks sit around the code rather than in it:

1. **The Terraform plan role is very broad and any same-repo pull request can assume it** (`ReadOnlyAccess`). That likely lets a PR branch read production secrets from SSM, including the database URL, without anything being merged. (F-01, High, needs one AWS check to confirm.)
2. **Privileged CI jobs run `npm ci` with an OIDC token available, and several actions are not pinned to a commit.** A compromised dependency or action could take AWS or GCP credentials. The Terraform apply role can also create roles with any trust policy and any inline policy, so it is effectively account admin. (F-02, F-03, Medium.)
3. **The production owner database URL is a repository-wide secret** usable from any branch's workflow. (F-04, Medium.)
4. **Sign-up reveals whether an email is registered**, and passwords have only an 8-character minimum with per-IP throttling. (F-05, F-07, Medium.)
5. **No security headers** (CSP, HSTS, frame-ancestors, nosniff). (F-06, Medium.)
6. **Rate limits key on the full IPv6 address**, so anyone with an IPv6 /64 can sidestep the search, auth and CV-import limits. (F-08, Medium.)
7. **User isolation is application-only**, and the least-privilege runtime database role is on an unmerged branch, so what role production uses today cannot be verified from code. (F-09, Medium, potential.)

**Do first:** restrict the plan role (F-01), move the database secret into a protected GitHub Environment (F-04), and turn on generic sign-up responses (F-05). Each of these is small.

---

## 2. Architecture and data flow

```
Browser ──HTTPS──▶ Cloud Run (europe-west1): Next.js 16.4.6 standalone, node:24-alpine, user `node`
                     │  proxy.ts (guest search limit) · app/api/* (JSON API) · Better Auth /api/auth/*
                     │  Server Components + one Server Action (loadMatchDayAction)
                     ├──▶ Neon Postgres 17 (aws-eu-west-2) via DATABASE_URL (node-postgres, Drizzle)
                     ├──▶ Upstash Redis REST (rate limits; HMAC'd IP / user IDs only)
                     ├──▶ Resend HTTPS API (verification, reset emails)
                     ├──▶ Google OAuth (sign-in)
                     └──▶ AWS Bedrock Nova Micro (CV import) via Google identity token → STS
                           AssumeRoleWithWebIdentity → role buzzscout-production-web-cv-extraction

AWS eu-west-2 (Terraform, state in S3 with versioning, SSE, TLS-only, lockfile)
  EventBridge Scheduler 05:00 → start-daily-workflow λ → Step Functions (Standard)
     prepare → ingest-board ×N (Greenhouse/Lever/Ashby public boards) → evaluate
     → extract-job-insights (Nova Micro) → list batches → embed-jobs (Titan v2)
     → run-daily-match (Titan, publishes to SQS) → reconcile-notifications → summarise
  SQS notifications (+DLQ, SSE-SQS) → notification λ → Resend digest emails
  Scheduler 03:30 → retention λ (90-day deletion)
  Secrets: SSM Parameter Store /buzzscout/production/<task>/* read at cold start
  CloudWatch logs (14 days), alarms → SNS email, monthly budget

CI/CD (GitHub Actions)
  ci.yml: format, lint, typecheck, unit, integration, build + Playwright, npm audit, Gitleaks
  terraform.yml: PR → plan (AWS plan role via OIDC); push to main → apply (AWS apply role)
  deploy.yml: after CI on main → migrate prod DB (MIGRATION_DATABASE_URL) → build image
              → GCP via Workload Identity → no-traffic revision → smoke → promote
  ops.yml: manual seed/refresh/backfill/reclassify against prod with MIGRATION_DATABASE_URL
```

### Trust boundaries

| Boundary                         | Untrusted side                                                   | Controls seen                                                                        |
| -------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Internet → Cloud Run             | Every request, `X-Forwarded-For`, query strings, bodies, uploads | Origin check, session lookup, Zod, body caps, rate limits                            |
| ATS providers → ingestion        | Job JSON and HTML                                                | Zod schemas, `html-to-text`, response-size cap, timeouts, https-only apply URLs      |
| Job text / CV text → Bedrock     | Prompt content                                                   | Delimiters escaped, forced tool, temperature 0, strict output schema, dictionary cut |
| Bedrock → database/UI            | Model output                                                     | Schema validation, normalisation, rendered as text                                   |
| GitHub → AWS/GCP                 | Workflow code from branches, npm packages, third-party actions   | OIDC subject conditions; see F-01 to F-04                                            |
| Email links → `/api/unsubscribe` | Token in query                                                   | AES-256-GCM token, HKDF keys                                                         |

### Sensitive data

Account email, password hash, Google account link, sessions (no IP or user agent), Profile (target roles, pay floor, home town, work history, projects, skills, summary), Applications and statuses, daily matches, notifications, activity days, Profile embeddings. CV files are read in memory and never stored; their redacted text goes to Bedrock. Shared tables (`employers`, `employer_boards`, `jobs`, `job_insights`) hold no personal data.

### Threat actors

Anonymous internet users and bots (scraping, abuse, cost exhaustion), credential stuffers, a signed-in user attacking other users (IDOR), a malicious employer advert (indirect prompt injection, stored XSS attempts), a compromised npm package or GitHub Action, a compromised GitHub account or collaborator, and a compromised email inbox.

---

## 3. Findings

Confidence: **Confirmed** (seen in code, behaviour certain), **Likely** (seen in code, one external fact unverified), **Potential** (depends on configuration outside the repository).

### F-01 — Terraform plan role has `ReadOnlyAccess` and any same-repo PR can assume it

- **Severity:** High · **Confidence:** Likely
- **Component:** AWS IAM, GitHub Actions
- **Location:** `infrastructure/terraform/bootstrap/plan-role-permissions.tf:3`, `infrastructure/terraform/bootstrap/github-oidc.tf:23`, `.github/workflows/terraform.yml:55-100`
- **Description:** The plan role trusts `repo:…:pull_request`, so any workflow run for a pull request from a branch in this repository can assume it. The role has the AWS managed `ReadOnlyAccess` policy. That policy includes `ssm:GetParameter*`, `lambda:GetFunction` (code download), `s3:GetObject` on every bucket, `logs:GetLogEvents` and more. SSM SecureStrings under `/buzzscout/production/*/` hold `DATABASE_URL`, `RESEND_API_KEY` and `UNSUBSCRIBE_SECRET`. If they use the AWS managed `aws/ssm` key, its key policy lets any principal in the account decrypt through SSM, so the plan role can likely read them in clear text.
- **Attack scenario:** Someone with push access (or a stolen GitHub token, or a malicious dependency run by `npm ci` in the plan job) opens a PR whose workflow runs `aws ssm get-parameters --with-decryption --names /buzzscout/production/workflow/DATABASE_URL`. No review or merge is needed. The PR's own copy of `terraform.yml` runs.
- **Preconditions:** Write access to the repository, or code execution in the plan job. Fork PRs are excluded by the `head.repo.full_name` check and cannot get OIDC tokens.
- **Impact:** Full read/write access to the production database (all user data), ability to send email as BuzzScout, ability to forge unsubscribe tokens.
- **Evidence:** trust condition `"${local.github_oidc_host}:sub" = "${var.github_subject_prefix}:pull_request"`; `policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"`.
- **Remediation:** Replace `ReadOnlyAccess` with a scoped read policy for exactly the resource types Terraform refreshes (`iam:Get*/List*` on `buzzscout-*`, `lambda:GetFunctionConfiguration`, `states:Describe*`, `sqs:GetQueueAttributes`, and so on). Add an explicit `Deny` on `ssm:GetParameter*`, `kms:Decrypt`, `lambda:GetFunction` (code URL), `logs:GetLogEvents`, `logs:FilterLogEvents`, `s3:GetObject` outside the state bucket, and `secretsmanager:GetSecretValue`. Consider a customer-managed KMS key for the SSM parameters whose key policy names only the worker roles. Optionally run plan only from a protected `environment` with required reviewers.
- **Verification:** From a scratch PR, assume the plan role and run `aws ssm get-parameter --with-decryption …`; it must be refused. `terraform plan` must still succeed.

### F-02 — Terraform apply role can create roles with any trust and any permissions

- **Severity:** Medium · **Confidence:** Confirmed
- **Location:** `infrastructure/terraform/bootstrap/apply-role-permissions.tf:55-75` (`ManageNamedRoles`), `:227` (`ManageNamedParameters`, `ssm:*`)
- **Description:** The apply role can `iam:CreateRole`, `iam:UpdateAssumeRolePolicy` and `iam:PutRolePolicy` on any role named `buzzscout-production-*`, with no permissions boundary. A role created this way can trust an external AWS account and carry `"Action": "*"`. The bootstrap roles themselves are protected by a Deny, which is good, but the escalation does not need them. `ssm:*` on the parameters also allows reading every secret.
- **Attack scenario:** Code merged to `main` (or a compromised action/dependency in the apply job, see F-03) creates `buzzscout-production-backdoor` trusting an attacker's account with an admin inline policy.
- **Preconditions:** Code execution in the apply job (runs only on push to `main`).
- **Impact:** Full AWS account takeover.
- **Remediation:** Create a permissions boundary policy (allowing only the services the workloads use) and require it with `Condition: { StringEquals: { "iam:PermissionsBoundary": <boundary ARN> } }` on `CreateRole`, `PutRolePolicy`, `AttachRolePolicy` and `PutRolePermissionsBoundary`; deny `DeleteRolePermissionsBoundary`. Narrow `ssm:*` to the write actions Terraform needs (it creates no parameters today, so it may need none). Protect `main` with required reviews and signed commits.
- **Verification:** With the apply role, `aws iam create-role` without the boundary must fail; `terraform apply` must still succeed.

### F-03 — CI supply chain: privileged jobs run install scripts with OIDC available, and actions are unpinned

- **Severity:** Medium · **Confidence:** Confirmed
- **Location:** `.github/workflows/terraform.yml:70,126` (`npm ci` with `id-token: write`), `.github/workflows/deploy.yml:58` (`npm ci` with `id-token: write`, before migrations and GCP auth), `.github/workflows/ci.yml` and `terraform.yml` (`actions/checkout@v4`, `actions/setup-node@v4`, `hashicorp/setup-terraform@v3`, `aws-actions/configure-aws-credentials@v4`, `gitleaks/gitleaks-action@v2`, `actions/upload-artifact@v4` — tags, not SHAs). No Dependabot or Renovate config.
- **Description:** When a job has `id-token: write`, every step, including npm `postinstall` scripts, can read `ACTIONS_ID_TOKEN_REQUEST_URL/TOKEN` and mint an OIDC token. In `deploy.yml` that token is accepted by the GCP Workload Identity provider (release service account) and the job later exposes `MIGRATION_DATABASE_URL`. A moved tag on a third-party action runs new code with the same rights. `deploy.yml` and `ops.yml` already pin by SHA; `ci.yml` and `terraform.yml` do not.
- **Impact:** AWS (F-01/F-02) or GCP release credentials, production database.
- **Remediation:** Pin every action by commit SHA. Run `npm ci --ignore-scripts` in privileged jobs where possible (check that `esbuild` and Playwright still work; they ship prebuilt binaries via optional dependencies), or build artefacts in an unprivileged job and pass them on. Give `id-token: write` only to the job that needs it and split install/build from the credentialed step. Add Dependabot for `github-actions` and `npm`. Consider `step-security/harden-runner` for egress control.
- **Verification:** `grep -n "uses:" .github/workflows/*.yml` shows only `@<40-hex>`; jobs with `id-token: write` have no lifecycle scripts.

### F-04 — Production owner database URL is a repository-wide secret

- **Severity:** Medium · **Confidence:** Likely (repository settings not visible)
- **Location:** `.github/workflows/deploy.yml:64`, `.github/workflows/ops.yml:48-66`
- **Description:** `MIGRATION_DATABASE_URL` is read as `secrets.MIGRATION_DATABASE_URL` with no `environment:`. Repository secrets are available to any workflow on any branch pushed by someone with write access. `ops.yml` is `workflow_dispatch`, which can be run against any branch, whose `npm run db:*` scripts could be changed on that branch. The same owner credential is used for routine data tasks (refresh, backfill) that do not need DDL rights.
- **Impact:** Full control of the production database, including the schema, from an unreviewed branch.
- **Remediation:** Move the secret into a GitHub Environment `production` with "Deployment branches: main only" (and a required reviewer for `ops`), and add `environment: production` to the deploy and ops jobs. Use a separate least-privilege role for the data tasks (DML on catalogue tables only). Enable Neon IP allow-listing if the plan supports it, or rotate the password after any collaborator change.
- **Verification:** A workflow on a non-main branch that echoes the secret length gets an empty value.

### F-05 — Sign-up reveals whether an email address has an account

> **Status (26 Dec 2026): accepted risk (D72).** The owner kept the current flow (sign-in before verification). Revisit before public launch.

- **Severity:** Medium · **Confidence:** Confirmed
- **Location:** `lib/auth/create-auth.ts:66-71`; behaviour in `node_modules/better-auth/dist/api/routes/sign-up.mjs:155,192-210`
- **Description:** Better Auth returns `422 USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` for an existing email unless `requireEmailVerification` is true or `autoSignIn` is false. Neither is set. The reset flow carefully avoids enumeration, but sign-up gives it away. Because `requireEmailVerification` is off, an unverified account is signed in immediately.
- **Attack scenario:** A script posts `/api/auth/sign-up/email` for a list of addresses and learns which people use a job-seeking service, which may reveal that they are looking to leave their employer. 60 attempts per minute per IP, more with F-08.
- **Impact:** Privacy disclosure; credential-stuffing targeting.
- **Remediation:** Set `emailAndPassword.requireEmailVerification: true` (gives a generic duplicate response and blocks unverified sign-in), and use `onExistingUserSignUp` to email the existing owner. Update the sign-up UI to show "Check your email" in every case. Add a regression test that sign-up for an existing and a new address returns the same status and body shape.
- **Verification:** Two sign-ups, one with an existing address, return identical responses.

### F-06 — No HTTP security headers or Content Security Policy

- **Severity:** Medium · **Confidence:** Confirmed in code (live responses not checked)
- **Location:** `next.config.ts:21` (no `headers()`), `proxy.ts` (sets headers only on the blocked page)
- **Description:** There is no `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy` (except some pages), `Permissions-Policy` or `frame-ancestors`/`X-Frame-Options`. `poweredByHeader` is left on (`X-Powered-By: Next.js`). React escaping makes XSS unlikely today, but a CSP is the safety net for provider and model text, and without `frame-ancestors` the signed-in pages (settings, delete account, status changes) can be framed for clickjacking.
- **Remediation:** Add `headers()` for all routes: `Strict-Transport-Security: max-age=63072000; includeSubDomains` (add `preload` once the domain is settled), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Content-Security-Policy` with `frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com; object-src 'none'` and a nonce-based `script-src` (Next supports nonces through the proxy). Start with `Content-Security-Policy-Report-Only`. Set `poweredByHeader: false`.
- **Verification:** `curl -sI https://<prod>/` shows the headers; securityheaders.com grade A; Playwright e2e still passes with the CSP enforced.

### F-07 — Weak protection against password guessing and credential stuffing

> **Status (26 Dec 2026): partly fixed.** Per-account limit of 10 sign-in or reset attempts per 15 minutes (PR #382). Breached-password check not done, by the owner's decision (D73).

- **Severity:** Medium · **Confidence:** Confirmed
- **Location:** `lib/auth/refuse-auth-request.ts`, `lib/auth/create-auth.ts:64-71`, `lib/config/parse-config.ts` (`AUTH_RATE_LIMIT_PER_MINUTE = 60`)
- **Description:** The only throttle is 60 auth requests per minute per IP, shared across all auth endpoints. There is no per-account limit, no lockout or backoff, no breached-password check, and the minimum length is Better Auth's default of 8. No MFA. A botnet can try many passwords against one account.
- **Remediation:** Add a second Upstash limiter keyed on the HMAC of the normalised email for `sign-in/email` and `request-password-reset` (for example 10 per 15 minutes per account). Enable Better Auth's `haveIBeenPwned` plugin (k-anonymity API), or raise `minPasswordLength` to 12. Plan optional TOTP for V4. Alert on `RATE_LIMITED` spikes.
- **Verification:** Integration test: the 11th sign-in for one email from rotating IPs within 15 minutes gets `429`.

### F-08 — IPv6 clients can sidestep every per-IP rate limit

- **Severity:** Medium · **Confidence:** Confirmed
- **Location:** `lib/rate-limit/index.ts:70-80`
- **Description:** The limiter key is the HMAC of the full client address. An IPv6 user usually controls a whole /64 (2^64 addresses), so they can change address per request. This defeats the guest search limit (20/min, 200/day), the auth limit (F-05, F-07) and the CV import IP limit (5/hour), which calls Bedrock and parses PDFs in worker threads.
- **Impact:** Scraping the catalogue, brute force, Cloud Run and Bedrock cost.
- **Remediation:** Normalise IPv6 to its /64 prefix (or /56) before hashing; keep IPv4 as the full address. Add a regression test that two addresses in the same /64 share a counter.
- **Verification:** Unit test on `identifyClient`.

### F-09 — User isolation exists only in application code; the runtime role is not merged

- **Severity:** Medium · **Confidence:** Potential
- **Location:** `db/client.ts:6`; `db/runtime-grants.ts` exists only on `origin/fix/runtime-db-grants` (commit `37b66a9`); `.github/workflows/deploy.yml` has no `db:grants` step on main. CLAUDE.md describes both as present.
- **Description:** Every query I checked scopes by the session user (`applications`, `notifications`, `check-ins`, `settings`, `profile`), and `__tests__/integration/security/v2-isolation-matrix.test.ts` guards the routes, so no IDOR was found. But there is no Row Level Security, and on main the code does not define which database role the web service uses. If production `DATABASE_URL` is the Neon owner role, any SQL injection or logic bug in the web tier gets DDL rights and every table. All daily-workflow Lambdas also share one `DATABASE_URL` parameter (`daily-workflow.tf`, `workflow_parameter_prefix`), so the ingestion and embedding tasks hold the same rights as matching and notification.
- **Remediation:** Merge `fix/runtime-db-grants` and confirm Cloud Run uses `buzzscout_runtime`. Give the workflow Lambdas their own role (catalogue DML, match and notification tables only). Consider RLS on user-owned tables keyed by a `SET LOCAL app.user_id` later; it is a meaningful defence in depth but costs complexity, so it can wait. Update CLAUDE.md, which currently describes unmerged code.
- **Verification:** `SELECT current_user` from the web service is `buzzscout_runtime`; `\dp` shows no `TRUNCATE`, `REFERENCES` or DDL for it.

### F-10 — Google Cloud configuration is not in code

- **Severity:** Medium · **Confidence:** Potential
- **Description:** Cloud Run settings (ingress, `allUsers` invoker, max instances, concurrency, CPU), the runtime service account's IAM roles, how secrets reach the service (Secret Manager or plain env vars), the release service account's roles, Workload Identity attribute conditions and Artifact Registry access are configured by hand. They could not be reviewed. Without `--max-instances`, abuse (F-08) can scale cost without limit. Deploy uses `gcloud run deploy` with no `--set-secrets`, so it relies on existing service config.
- **Remediation:** Capture these in Terraform (a small `google` provider root) or at least a checked-in `gcloud` script. Check: the Workload Identity provider has an `attribute_condition` restricting `assertion.repository_id` and `assertion.ref == 'refs/heads/main'`; the release SA has only `roles/run.developer`, `roles/artifactregistry.writer` and `iam.serviceAccountUser` on the runtime SA; the runtime SA has no project-level roles; secrets come from Secret Manager; `max-instances` is set (for example 4); a GCP budget alert exists.
- **Verification:** `gcloud run services describe buzzscout --format=yaml`, `gcloud iam workload-identity-pools providers describe …`.

### F-11 — Unsubscribe changes state on GET and tokens never expire

- **Severity:** Low · **Confidence:** Confirmed
- **Location:** `lib/notifications/unsubscribe-route.ts:32-46`
- **Description:** Mail security scanners and link previewers fetch links in emails, which can turn off digests without the person's action. Tokens have no expiry, so an old forwarded email keeps working. Impact is limited to turning off digests.
- **Remediation:** Make GET render a confirmation page with a POST button, and add RFC 8058 `List-Unsubscribe` and `List-Unsubscribe-Post` headers for one-click unsubscribe. Optional: include an issue date in the token and accept it for, say, a year.

### F-12 — CV import is open to guests and relies on alarms rather than hard caps

- **Severity:** Low · **Confidence:** Confirmed in code (whether `CV_IMPORT_ENABLED` is true in production is unknown)
- **Location:** `lib/cv/cv-import-route.ts`, `lib/rate-limit/index.ts` (`checkCvImportLimit`), `infrastructure/terraform/cv-extraction.tf` (alarms only)
- **Description:** Guests can import a CV (5 per hour per IP; F-08 weakens that). Each import parses a file in a worker thread (good limits: 10 pages, 3 s, 256 MB) and makes one Nova Micro call. The hourly token alarm notifies but does not stop spending.
- **Remediation:** Fix F-08 first. Consider requiring sign-in or a Turnstile-style challenge for guest imports, plus a global daily cap in Upstash that fails closed. Set Cloud Run `max-instances`.

### F-13 — Indirect prompt injection from job adverts can shape insights

- **Severity:** Low · **Confidence:** Confirmed (bounded)
- **Location:** `lib/insights/insight-prompt.ts`, `lib/domain/normalise-model-insights.ts`
- **Description:** Controls are strong: delimiters are escaped, the system prompt marks the advert as data, output is forced through a tool schema, skills are cut to a dictionary, and everything is rendered as text. An advert can still steer `requirements` text, `seniorityHint` and `minYearsRequired`, which feed ranking and the "What they're asking for" section. Since the catalogue is curated and the advert's employer already controls the advert, the impact is limited to an employer inflating its own match. No tools, SQL or code are model-driven.
- **Remediation:** Keep as is. Optionally cap `requirements` entries to text that appears in the description (substring check), so the model can only quote, not invent.

### F-14 — Bootstrap Terraform state is only on a laptop

- **Severity:** Low · **Confidence:** Confirmed
- **Location:** `infrastructure/terraform/bootstrap/terraform.tfstate` (git-ignored, local backend)
- **Description:** The bootstrap root (OIDC provider, plan/apply roles, state bucket) keeps its state locally. It holds ARNs, not secrets, but losing it complicates recovering or changing the roots of trust, and the laptop becomes a place where account structure is recorded.
- **Remediation:** After creation, migrate bootstrap state into the state bucket under its own key, or keep an encrypted backup.

### F-15 — Smaller observations

| ID    | Severity | Observation                                                                                                                                                                                                                     | Suggestion                                                                                                          |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| F-15a | Low      | SNS alarm topic has no encryption (`observability.tf:183`). Alarm content is not sensitive.                                                                                                                                     | `kms_master_key_id = "alias/aws/sns"`.                                                                              |
| F-15b | Low      | Deploy migrates the production database before the image is built and smoke-tested (`deploy.yml:61-65`); a failed release leaves a migrated schema with old code. The no-traffic tag URL is reachable if the service is public. | Keep migrations backward-compatible (expand/contract) and document it; consider requiring an ID token for tag URLs. |
| F-15c | Low      | Unverified email accounts can sign in. An attacker who registers a victim's address first blocks the victim's later Google sign-in (`requireLocalEmailVerified`) until they reset the password.                                 | Open with F-05, accepted as part of D72.                                                                            |
| F-15d | Info     | `experimental.agentFeedback: true` in `next.config.ts` ships to production. I could not confirm what surface it adds.                                                                                                           | Confirm it is dev-only, or gate it on `NODE_ENV`.                                                                   |
| F-15e | Info     | Guest search fails open when Upstash is down (decision D38).                                                                                                                                                                    | Accepted; make sure `RATE_LIMIT_FAIL_OPEN` logs alert.                                                              |
| F-15f | Info     | Profile embeddings rely on heuristic redaction; names in free text may remain (documented). Embeddings are personal data.                                                                                                       | Covered by retention and account deletion; mention in the privacy notice if not already.                            |
| F-15g | Info     | `sqlTextList` builds quoted SQL by hand (`db/sql-list.ts`). Only constant lists are passed today.                                                                                                                               | Keep it to constants; a lint rule or comment-free name like `sqlConstantTextList` would make that clear.            |
| F-15h | Info     | `npm audit` clean; Next 16.4.6, React 19.3, Better Auth 1.7.31 have no advisories in the lockfile today.                                                                                                                        | Keep Dependabot (F-03).                                                                                             |

---

## 4. Risk matrix

| Severity      | Count | IDs                                                  |
| ------------- | ----- | ---------------------------------------------------- |
| Critical      | 0     | —                                                    |
| High          | 1     | F-01                                                 |
| Medium        | 9     | F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-09, F-10 |
| Low           | 4 + 3 | F-11, F-12, F-13, F-14, F-15a–c                      |
| Informational | 5     | F-15d–h                                              |

---

## 5. Remediation roadmap

**Immediate (no Critical findings; do the High now)**

1. F-01: replace the plan role's `ReadOnlyAccess` with a scoped policy plus explicit denies on secret reads. Bootstrap change, applied by hand.

**Within 7 days** 2. F-04: GitHub Environment `production` for `MIGRATION_DATABASE_URL`, main only, reviewer for ops. 3. F-05: `requireEmailVerification: true`, generic sign-up response, UI copy, regression test. 4. F-03: pin all actions by SHA, add Dependabot, remove install scripts from OIDC jobs. 5. F-02: permissions boundary on roles the apply role creates.

**Within 30 days** 6. F-06: security headers and CSP (report-only first). 7. F-08: IPv6 /64 normalisation. 8. F-07: per-account sign-in limit and breached-password check. 9. F-09: merge runtime grants, confirm the production role, separate the workflow Lambda role. 10. F-10: capture Cloud Run and GCP IAM in code; set `max-instances`.

**Ongoing** 11. F-11 to F-15, MFA (V4), data export (V4), quarterly access review, secret rotation schedule.

---

## 6. Security checklist

| Area                 | Status  | Notes                                                                                                                                           |
| -------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication       | ⚠️      | Better Auth, secure cookies, hashed verification identifiers, reset revokes sessions, 10-minute fresh age for deletion; gaps F-05, F-07, no MFA |
| Session management   | ✅      | No IP/UA stored; server lookups don't refresh; sign-out unthrottled                                                                             |
| OAuth                | ✅      | `disableImplicitSignUp`, linking only into verified accounts, `/link-social` disabled, trusted origin                                           |
| Authorisation / IDOR | ✅      | All queries scoped by session user; isolation matrix test; no user ID from client                                                               |
| CSRF                 | ✅      | `Origin` equality on every mutation; Better Auth origin check; Server Action origin check                                                       |
| Input validation     | ✅      | Strict Zod, 8 KB body cap (128 KB profile), NUL rejection, CV byte and ZIP-bomb limits                                                          |
| Injection            | ✅      | Drizzle parameterised; `sql.raw` only with constants                                                                                            |
| XSS                  | ✅ / ⚠️ | No `dangerouslySetInnerHTML`; provider HTML to text; email HTML escaped; no CSP (F-06)                                                          |
| Open redirect        | ✅      | `safeNextPath` rejects `//`, backslashes, non-ASCII                                                                                             |
| SSRF                 | ✅      | Only catalogue boards fetched; no user URLs                                                                                                     |
| Security headers     | ❌      | F-06                                                                                                                                            |
| Rate limiting        | ⚠️      | Present for search, auth, CV; F-07, F-08                                                                                                        |
| Caching              | ✅      | Only the non-personal coverage summary uses `"use cache"`; API responses `no-store`                                                             |
| Secrets in code      | ✅      | None found; config validated; SSM at runtime; nothing in Lambda env or TF state                                                                 |
| Secrets in CI        | ⚠️      | F-01, F-03, F-04                                                                                                                                |
| AWS IAM (workloads)  | ✅      | Per-function roles, single-model Bedrock ARNs, scoped SSM paths, SourceArn conditions on Scheduler/SFN                                          |
| AWS IAM (CI)         | ⚠️      | F-01, F-02                                                                                                                                      |
| Lambda               | ✅      | Node 24, arm64, timeouts, JSON logs 14 days, input Zod-validated, error class only logged                                                       |
| SQS                  | ✅      | SSE-SQS, DLQ 5 receives, IDs only in payloads, batch failures, idempotent Resend key                                                            |
| Step Functions       | ✅      | Logging ERROR without execution data; retries with jitter; IDs only                                                                             |
| Scheduler            | ✅      | Role trust bound to schedule group; idempotent execution name                                                                                   |
| Bedrock / AI         | ✅      | Invocation logging blocked by test; delimiters; forced tools; schema; caps; alarms                                                              |
| Terraform            | ⚠️      | Versions constrained; state encrypted, versioned, TLS-only, locked; no scanners in CI; F-14                                                     |
| GCP                  | ❓      | F-10                                                                                                                                            |
| Neon                 | ⚠️      | TLS by Neon default; least-privilege role unmerged (F-09); backups/PITR window not visible                                                      |
| Logging privacy      | ✅      | No emails, IPs, tokens or CV text in logs; dev request log ignores token URLs                                                                   |
| Monitoring           | ✅ / ⚠️ | Alarms on workflow, DLQ, Bedrock, retention, budget; no alerting on auth anomalies                                                              |
| Privacy / retention  | ✅ / ⚠️ | 90-day retention job, cascading deletion, CV not stored, notice names processors; no self-serve export yet                                      |
| Dependencies         | ✅ / ⚠️ | `npm audit` clean, Gitleaks in CI; no Dependabot (F-03)                                                                                         |
| Container            | ✅      | Multi-stage, non-root `node`, standalone output; base image tag not digest-pinned, no image scan                                                |

---

## 7. Privacy and compliance notes (needs specialist review)

- **Lawful basis and notice.** `app/privacy/page.tsx` names Amazon Bedrock, Google, Neon, Upstash and Resend and gives 90-day retention. A data-protection specialist should confirm the lawful basis for profiling (job matching is automated processing of career data) and whether Article 22 applies to ranking.
- **International transfers.** Cloud Run runs in `europe-west1` (Belgium, EEA, covered by the UK adequacy regulations); AWS and Neon are in London. Upstash, Resend and Google OAuth regions and sub-processors should be confirmed and listed. US-headquartered processors may need the UK IDTA or Data Bridge reliance documented.
- **Data subject rights.** Deletion is self-serve and cascades. Access and portability have no self-serve export (planned for V4); a manual process and response deadline (one month) should be written down now.
- **CV processing.** CV text goes to Bedrock after contact redaction, is not stored and is not logged (privacy test with canaries). Bedrock does not retain prompts by default; keep invocation logging off (guarded by a unit test).
- **Breach readiness.** No incident runbook or 72-hour ICO notification procedure was found in the repository. Write a one-page runbook: who decides, how to rotate each secret (Neon password, Better Auth secret, Resend key, unsubscribe secret, Upstash token, Google client secret), how to revoke sessions (`DELETE FROM sessions`), and the ICO reporting steps.
- **Age.** Sign-up has a 16+ confirmation for Google; check it applies to email sign-up too.

---

## 8. Recommended tooling

| Tool                                                         | Where                  | Purpose                                                     |
| ------------------------------------------------------------ | ---------------------- | ----------------------------------------------------------- |
| Gitleaks (already in CI)                                     | PR + pre-commit        | Secrets in commits                                          |
| GitHub secret scanning + push protection                     | Repository setting     | Blocks known token formats at push                          |
| Dependabot (npm, github-actions, docker)                     | Repository             | Dependency and action updates                               |
| `npm audit --audit-level=high` (already in CI)               | PR                     | Known vulnerable packages                                   |
| Semgrep (`p/typescript`, `p/nextjs`, `p/react`, `p/secrets`) | PR                     | SAST for injection, unsafe redirects, missing auth patterns |
| Checkov or Trivy `config`                                    | PR in `terraform.yml`  | IaC misconfiguration (IAM wildcards, encryption)            |
| TFLint with AWS ruleset                                      | PR                     | Terraform correctness                                       |
| Trivy `image`                                                | Deploy, before push    | Container CVEs in `node:24-alpine`                          |
| zizmor or actionlint                                         | PR                     | Workflow injection, unpinned actions, excessive permissions |
| OWASP ZAP baseline                                           | Weekly against staging | Headers, cookies, passive issues                            |
| securityheaders.com / Mozilla Observatory                    | After F-06             | Header check                                                |

---

## 9. Proposed CI/CD security pipeline

```
PR:
  1. Gitleaks (exists)                      → fail on finding
  2. npm audit --audit-level=high (exists)  → fail
  3. Semgrep (new)                          → fail on ERROR severity
  4. actionlint + zizmor (new)              → fail on unpinned actions / dangerous triggers
  5. terraform fmt/validate/test (exists) + Checkov/Trivy config (new) → fail on HIGH
  6. Unit, integration, Playwright with axe (exists)
  7. terraform plan with a narrowed plan role (F-01)
main:
  8. Build image with digest-pinned base → Trivy image scan → fail on HIGH/CRITICAL
  9. environment: production (branch = main, secrets scoped)  (F-04)
 10. Migrate (expand-only) → deploy no-traffic → smoke → promote (exists)
 11. terraform apply with permissions-boundary-constrained role (F-02)
Weekly:
 12. ZAP baseline against staging; Dependabot PRs; review IAM Access Analyzer findings
```

---

## 10. Residual risks

- **Single owner.** One GitHub account controls code, CI, AWS, GCP and Neon. Hardware-key MFA on GitHub, AWS root, GCP and Neon accounts is the strongest single control and cannot be set from code.
- **Third-party services.** Neon, Upstash, Resend, Google and AWS Bedrock are trusted processors; an incident at any of them is outside BuzzScout's control.
- **Fail-open search limit** (D38) trades abuse resistance for availability.
- **Heuristic redaction** before embeddings and Bedrock cannot remove every name in free text.
- **Curated-catalogue trust.** Employers control their adverts; prompt-injection impact is bounded but not zero.
- **Budget alerts are notifications, not stops.** A spike is detected after cost is incurred.
- **Unverified configuration.** Everything in F-10 and the KMS key behind F-01 must be checked in the consoles.

---

## 11. Strengths worth keeping

- Thin route handlers built from factories with injected dependencies, so security behaviour is unit- and integration-tested.
- An isolation matrix test that fails when a new route is not registered.
- Origin checks on every mutation, strict schemas, explicit body caps (including the streamed cap for multipart).
- Hostile-file defences for CVs: byte-sniffed types, ZIP inflation budget, PDF parsing in a time- and memory-limited worker thread, canary-based privacy test.
- Apply links limited to `https:` on provider hosts or the employer's own host, with no credentials or ports.
- AWS workloads: one role per function, model-specific Bedrock ARNs, SSM path scoping, confused-deputy conditions, no secrets in env vars or state.
- Unsubscribe tokens with AEAD and HKDF; Resend idempotency keys; IDs-only queue payloads.
- Logs that drop library messages, emails, tokens and IPs.

---

## 12. Remediation phase

No changes were made. Proposed order for approval, one at a time with regression tests: F-01 → F-04 → F-05 → F-03 → F-02 → F-06 → F-08 → F-07 → F-09 → F-10. F-01, F-02 and F-04 are infrastructure or repository-setting changes that need a manual bootstrap apply or a settings change by the owner.
