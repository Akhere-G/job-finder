# 09 — Security & Privacy Specification

**Status:** Canonical · **Decisions:** [README](README.md) · **Related:** [Data model](04_Database_Schema_and_Data_Model.md) §9, [Privacy notice](11_Privacy_Notice_V1.md), [Catalogue](12_Employer_Catalogue.md)

## 1. Context

The service is for UK users aged 16 and over (D12).

| Version | What it adds                                                                  |
| ------- | ----------------------------------------------------------------------------- |
| V1      | Anonymous: hashed IP rate limiting, browser-local saves                       |
| V2      | Better Auth accounts, Profiles, saved searches with run history, Applications |
| V3      | AWS workers, embeddings of job and career text, email digests                 |

Public job data is kept; personal data is not kept beyond its purpose.

## 2. Data inventory

| Data                                   | Version                 | Where                                             | Retention                                                                                  | Handling                                                                |
| -------------------------------------- | ----------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Search criteria (guest)                | V1                      | Memory only                                       | Not stored                                                                                 | Never logged                                                            |
| IP address                             | V1                      | HMAC-SHA-256 hash held by Upstash Ratelimit (D58) | Expires with its window, at most 48 hours                                                  | Raw IP never stored, logged or sent by the app                          |
| Request logs                           | V1                      | Cloud Logging (Google adds IP and user agent)     | 30 days                                                                                    | Owner access only                                                       |
| Browser saves                          | V1                      | User's `localStorage`                             | Until removed                                                                              | Not sent to the server in V1                                            |
| Name, email, auth identities, sessions | V2                      | Neon (Better Auth)                                | Until account deletion                                                                     | Library-managed hashing and tokens                                      |
| Profile (summary, skills, experience)  | V2                      | Neon                                              | Until account deletion                                                                     | Owner-scoped queries                                                    |
| Saved searches, runs, matches          | V2                      | Neon                                              | Runs and matches 90 days, except the latest per search (D44); all deleted with the account | Owner-scoped                                                            |
| Applications                           | V2                      | Neon                                              | Until account deletion                                                                     | Owner-scoped                                                            |
| Onboarding draft                       | V2                      | `localStorage`                                    | Until onboarding completes                                                                 | Criteria only                                                           |
| Activity days                          | V2                      | Neon                                              | 90 days                                                                                    | Beta metrics only (D35)                                                 |
| Email address sent to Resend           | V2 (auth), V3 (digests) | Resend                                            | Resend's retention                                                                         | Auth email; digests only to verified, opted-in addresses                |
| Profile and search embeddings          | V3                      | Neon; text sent to the embedding provider         | Until changed or account deletion                                                          | Career text only: no names or contact details (D08)                     |
| Notifications and deliveries           | V3                      | Neon                                              | 90 days                                                                                    | Job IDs and statuses; no email bodies stored                            |
| Workflow history, queue messages       | V3                      | Step Functions (90 days), SQS (≤ 4 days + DLQ)    | Platform retention                                                                         | IDs only, never personal fields                                         |
| Job metadata                           | V1                      | Neon                                              | Kept                                                                                       | Public, untrusted content                                               |
| Job descriptions and embeddings        | V1 / V3                 | Neon                                              | Cleared 90 days after the job closes (V3+)                                                 | Public, untrusted content                                               |
| Backups                                | V1+                     | Neon point-in-time history                        | Plan window (e.g. 7 days)                                                                  | Disclosed in the privacy notice; deletions re-applied after any restore |

## 3. Authentication and authorisation (V2+)

- **Auth library.** Better Auth with UUID IDs. No home-grown password storage. Google-only users have no password.
- **Sessions and ownership.** Every authenticated route and server component checks the server-side session. Ownership is enforced inside the database query, including nested runs and notifications. Another user's record returns 404.
- **Cookies and redirects.** Cookies are `Secure`, `HttpOnly`, `SameSite=Lax`. Mutations check the request origin. Trusted origins and OAuth redirects are allow-listed per environment.
- **Reset tokens.** Single-use and short-lived, never logged. Responses don't reveal whether an email exists.
- **Account linking and deletion.** Google is linked only into an account whose email is verified (D38). Account deletion needs a fresh session and confirmation (D34), and makes queued work for that user finish as no-ops.

## 4. Abuse prevention

- **Rate limits.** As listed in D11. Board fetches are bounded globally, so visitors can't drive provider traffic.
- **Client IP.** Taken only from the hop that Google's front end appends on Cloud Run.
- **On-demand runs.** From V2, runs are limited per user.

## 5. Ingestion and model boundaries

| Boundary                                    | Requirements                                                                                                                                                                                                                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ATS reads (V1+)                             | Allow-listed ATS hosts only. Board identity (`provider`, `region`, `board_token`) comes only from the reviewed catalogue. No user-supplied URLs; no off-list redirects. Cap pages, response size, total time and concurrency. A truncated or invalid response is incomplete and can't close jobs |
| Provider content (V1+)                      | HTML converted to plain text at ingestion and rendered as text (no `dangerouslySetInnerHTML`). Apply links `https:` on allow-listed hosts, opened with `rel="noopener noreferrer"`                                                                                                               |
| Embedding inputs (V3)                       | Only the needed job and career text. Strip contact details from career text before sending. Check the provider's retention, region and terms before enabling                                                                                                                                     |
| Queue and workflow inputs (V3)              | IDs and control fields only. Producers restricted by IAM principal. Workers recheck ownership, status and versions before any write or send                                                                                                                                                      |
| Digests (V3)                                | Account-level and per-search opt-in; verified recipient; one-click unsubscribe; minimal content; uniqueness constraints plus provider idempotency                                                                                                                                                |
| Prompt injection (V5, if an LLM is adopted) | Job text is data; schema-validated, clamped outputs; no tools; deterministic fallback                                                                                                                                                                                                            |

## 6. Platform controls

- **Security headers:** CSP, `frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Database access:** TLS to Neon. Separate least-privilege roles for the app, the workers and migrations.
- **Service identities:**
  - Cloud Run and each Lambda can read only their own secrets: GCP Secret Manager for the web app, SSM Parameter Store for the Lambdas.
  - From V3, the web app's AWS role can only send to `search-run-requests`, through federated credentials with no long-lived keys.
  - The starter can only start the daily workflow.
  - Each Lambda role is scoped to its own queues, secrets and log group.
- **Queues:** SQS server-side encryption. DLQ contents never contain personal fields.
- **Logs:**
  - Structured JSON with the request ID (from V3 also the run date, execution ARN, board ID and SearchRun ID).
  - Never IPs, emails, tokens, keys, criteria text, career text, descriptions, embeddings or provider error bodies.
  - Retention: app logs 30 days, workers 14 days.

## 7. Privacy, transparency and rights

- **Privacy notice.** `11_Privacy_Notice_V1.md` is published at `/privacy` before the V1 beta. It is extended for accounts in V2 and for AWS, the embedding provider and email digests in V3, before each beta. The owner fills in the controller details (D30).
- **Cookies and storage.** No cookies and no analytics in V1. V2 adds only the strictly necessary session cookie (D35), so no consent banner is needed.
- **Lawful bases:**
  - Legitimate interests: running the service, security and rate limiting.
  - Contract: account features.
  - Consent: email digests, opted in per account and per search.
- **Data location.** Cloud Run in Belgium (UK adequacy for the EEA). Neon and AWS in London. The embedding provider's region is confirmed with D09.
- **Rights.** Account deletion is self-service from V2; export from V4; other rights by email.
- **Profiling.** Ranking is advisory and explained; users see why a job ranked.

## 8. Incident response

- **Suspected breach:** contain, preserve evidence, rotate credentials, assess scope, restore service, decide on ICO reporting within 72 hours, and record the decision.
- **Faulty digests:** disable the Scheduler and the notification event source mapping.
- **Poisoned job content:** disable the board.
- **Cost abuse:** apply the pause runbook (`08`).

## 9. Security gates by version

| Version | Must pass before beta                                                                                                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1      | Rate limits and IP extraction, provider allowlist, text-only rendering, security headers, no secrets in the repo or images, privacy notice live                                                |
| V1.5    | Filter validation; no inferred company or sponsorship data                                                                                                                                     |
| V2      | Better Auth flows and auth rate limits (D38), tenant-isolation tests, import validation, validated redirects, updated notice, self-service deletion                                            |
| V3      | Least-privilege IAM per Lambda and for the web app's SQS access, encrypted queues, IDs-only payloads, digest consent and unsubscribe, DLQ alarms, notice updated for AWS, embeddings and email |
| V4      | Export, authenticated-route rate limits, security review                                                                                                                                       |
| V5      | AI data minimisation and prompt-injection tests for any adopted LLM                                                                                                                            |
