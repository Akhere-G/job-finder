# 05 — API Specification

**Status:** Canonical design; becomes executable as each route's Zod schemas are written. **Decisions:** [README](README.md) · **Related:** [Data model](04_Database_Schema_and_Data_Model.md), [Technical design](01_Technical_Design_Document.md)

Next.js route handlers on Cloud Run. Request and response shapes are validated at runtime with Zod; TypeScript types are inferred from the same schemas and shared with the UI (DRY).

## 1. Conventions

- **Format.** Prefix `/api`, no version segment. JSON only, except Better Auth's own flows under `/api/auth/*`.
- **Envelope.** `{ "data": …, "meta": … }` on success; `{ "error": { "code", "message", "details"? } }` on failure. Every response has `x-request-id`, and `meta.requestId` repeats it.
- **Values.** IDs are UUID strings. Timestamps are ISO-8601 UTC. Salaries are whole currency units. Work mode values are `remote`, `hybrid`, `in-office` and `unspecified`.
- **Status codes:**

| Code  | Meaning                                                     |
| ----- | ----------------------------------------------------------- |
| `400` | Malformed JSON                                              |
| `401` | Unauthenticated                                             |
| `404` | Not found, including another user's record                  |
| `409` | Version or idempotency conflict                             |
| `413` | Body too large                                              |
| `422` | Invalid field                                               |
| `429` | Rate limited (with `Retry-After`)                           |
| `502` | All job sources failed and nothing is cached (V1–V2)        |
| `503` | Database unavailable, or work could not be accepted durably |

- **Caching and ownership.** `Cache-Control: no-store` on search and every authenticated response. From V2, ownership is enforced inside the database query; clients never send a user ID. Cookie-authenticated mutations check the request origin.
- **Idempotency.** Run-triggering mutations (onboarding, create search, criteria edit, run now) accept an `Idempotency-Key` header. It is bound to the user, the operation and the search. A replay returns the original result; reusing a key with a different payload returns `409`.

## 2. Endpoints

| Version | Method             | Path                                        | Auth                    | Purpose                                                                              |
| ------- | ------------------ | ------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------ |
| V1      | POST               | `/api/search`                               | Anonymous, rate limited | Guest search (§3)                                                                    |
| V2      | *                  | `/api/auth/*`                               | —                       | Better Auth handlers, including user deletion                                        |
| V2      | POST               | `/api/onboarding`                           | Session                 | Create Profile, first SavedSearch and first run                                      |
| V2      | GET, PUT           | `/api/profile`                              | Session                 | Read or update career fields                                                         |
| V2      | GET, POST          | `/api/saved-searches`                       | Session                 | List; create a search and its first run                                              |
| V2      | GET, PATCH, DELETE | `/api/saved-searches/:searchId`             | Owner                   | Read; rename, edit criteria, pause, resume, archive, alerts (V3); delete permanently |
| V2      | POST               | `/api/saved-searches/:searchId/runs`        | Owner                   | Run now (§5)                                                                         |
| V2      | GET                | `/api/saved-searches/:searchId/runs`        | Owner                   | Run history (cursor pagination, newest first)                                        |
| V2      | GET                | `/api/saved-searches/:searchId/runs/:runId` | Owner                   | Run status and ranked results                                                        |
| V2      | GET                | `/api/applications`                         | Session                 | List own applications                                                                |
| V2      | PUT, DELETE        | `/api/applications/:jobId`                  | Session                 | Create/update or remove own application                                              |
| V2      | POST               | `/api/imports/saved-jobs`                   | Session                 | Import browser-local saves                                                           |
| V3      | GET                | `/api/notifications`                        | Session                 | Digest history                                                                       |
| V3      | PATCH              | `/api/notifications/:notificationId`        | Owner                   | Mark read                                                                            |
| V3      | GET, PATCH         | `/api/settings`                             | Session                 | Account-wide email digests on/off                                                    |
| V3      | GET                | `/api/unsubscribe?token=…`                  | Signed token            | One-click unsubscribe for one search's digest                                        |
| V4      | GET                | `/api/account/export`                       | Session                 | Export own data as JSON                                                              |

Pages read data through server components and services directly; there is no public `GET /api/jobs/:jobId` until a client needs JSON (YAGNI). The catalogue has no public API (`12`).

## 3. `POST /api/search` (V1)

**Request**

```json
{
  "roles": ["Backend Engineer", "Software Engineer"],
  "location": "london",
  "workMode": "hybrid",
  "yearsExperience": 4,
  "minSalary": 55000,
  "salaryPeriod": "year",
  "salaryCurrency": "GBP",
  "skills": ["TypeScript", "AWS"],
  "limit": 20
}
```

**Validation rules:**

- Body ≤ 8 KB. Unknown fields are rejected.
- `roles`: 1–5 non-blank strings, each ≤ 60 characters.
- `location`: a key from the UK list (D05).
- `workMode`: required.
- `yearsExperience`: optional integer 0–50.
- `minSalary`: optional positive integer. When present, `salaryPeriod` and `salaryCurrency` are required.
- `skills`: optional, ≤ 15 strings, each ≤ 40 characters.
- `limit`: 10–20, default 20.

**Behaviour:**

- V1–V2: stale boards are refreshed within a 12-second deadline (D15).
- V3+: the request reads the catalogue only.
- No personal data is stored.

**200 response**

```json
{
  "data": {
    "results": [
      {
        "jobId": "6f1c2b9e-8d3a-4c1e-9a77-2f5b8c0d1e42",
        "title": "Backend Engineer",
        "company": { "id": "0b6a…", "name": "Example Employer" },
        "location": "London, UK",
        "workMode": "hybrid",
        "salary": null,
        "fitSummary": "Strong fit on role, location and hybrid work",
        "reasons": [
          "Title matches Backend Engineer",
          "Based in London",
          "Mentions TypeScript and AWS"
        ],
        "missingInformation": ["salary"],
        "applyUrl": "https://job-boards.greenhouse.io/example/jobs/123",
        "source": "greenhouse",
        "postedAt": null,
        "firstSeenAt": "2026-11-23T11:00:00Z",
        "lastCheckedAt": "2026-11-24T08:12:00Z"
      }
    ]
  },
  "meta": {
    "resultCount": 1,
    "boardsChecked": 32,
    "boardsFetchedNow": 3,
    "partialCoverage": false,
    "oldestCheckAt": "2026-11-23T09:30:00Z",
    "requestId": "req_01J…"
  }
}
```

- `salary`, when present: `{ "min": 50000, "max": 65000, "currency": "GBP", "period": "year" }`.
- The numeric score is not returned (D17); results arrive already in score order.
- `partialCoverage` is true when any eligible board could not be refreshed and is older than its freshness window.
- `boardsFetchedNow` is always 0 from V3.

**429:** `{ "error": { "code": "RATE_LIMITED", "message": "You've reached the search limit. Try again later." } }` with `Retry-After`.

**422:** `{ "error": { "code": "INVALID_FIELD", "message": "…", "details": [{ "field": "salaryPeriod", "message": "Choose a salary period" }] } }`.

## 4. Onboarding, profile and saved searches (V2)

### `POST /api/onboarding`

```json
{
  "criteria": {
    "roles": ["Backend Engineer"],
    "location": "london",
    "workMode": "hybrid",
    "yearsExperience": 4,
    "minSalary": null,
    "salaryPeriod": null,
    "salaryCurrency": null,
    "skills": ["TypeScript"]
  },
  "profile": {
    "summary": "Backend engineer working on payments APIs",
    "skills": ["TypeScript", "PostgreSQL"],
    "yearsExperience": 4
  }
}
```

- **Transaction:** in one transaction it creates the Profile, a SavedSearch named by D06, and a pending SearchRun (`trigger = created`), and sets `onboarded_at`.
- **Execution:** V2 executes the run in-process before responding. V3 sends it to the queue and responds `202`.
- **Response:** `201` with `{ profile, savedSearch, searchRun }`.
- **Repeat calls:** `409 ONBOARDING_COMPLETE` if already onboarded. The client then offers "Save as another search" (→ `POST /api/saved-searches`) or "Discard".

### `GET`/`PUT /api/profile`

- **Fields:** `PUT` takes `{ "summary", "skills", "yearsExperience", "expectedVersion" }`.
- **Version:** a change to any of these increases `version`. A stale `expectedVersion` returns `409`.
- **Reruns:** V2 does not rerun searches (rules scoring doesn't read the Profile). V3 creates one `profile_changed` run per active search and queues them. The response lists their IDs.
- **No profile:** `GET` returns `404 PROFILE_NOT_FOUND` if none exists.

### Saved searches

- **`POST /api/saved-searches`** takes `{ "name"?, "criteria", "alertsEnabled"? }`. It creates the search (`status = active`) and a pending run (`trigger = created`), without changing other searches. Response: `201` with the search and run.
- **`PATCH /api/saved-searches/:searchId`** takes any of `name`, `criteria` (with `expectedCriteriaVersion`), `status` (`active`, `paused`, `archived`) and `alertsEnabled` (V3):
  - **A criteria change** that alters the hash increases `criteriaVersion` and creates a `criteria_changed` run in the same transaction. A stale `expectedCriteriaVersion` returns `409`.
  - **Resuming** (`paused` → `active`) creates an `on_demand` run.
  - **Pausing or archiving** makes in-flight runs finish as `superseded`.
- **`DELETE`** deletes the search and its history after confirmation. Archiving is the default action in the UI.
- **Responses** include `id`, `name`, `status`, `criteria`, `criteriaHash`, `criteriaVersion`, `alertsEnabled`, `latestRun` (`id`, `status`, `completedAt`, `resultCount`, `partialCoverage`) and timestamps.

## 5. Runs and results (V2)

### `POST /api/saved-searches/:searchId/runs`

- **Request:** requires the `Idempotency-Key` header. The search must be `active`, otherwise `409 SEARCH_NOT_ACTIVE`. Rate limited per user (D11).
- **V2:** creates the run and executes it in-process (12-second deadline, stale boards refreshed). Returns `201` with the completed run, or with `status: "failed"` and an error code.
- **V3:**
  - Creates the run, sends `{ searchRunId }` to `search-run-requests`, and returns `202` with `{ searchRunId, status: "pending", dispatchStatus: "sent" }`.
  - If the database row committed but the send could not be confirmed, returns `202` with `dispatchStatus: "pending"`. The client may retry with the same key, which re-sends the same run.

### `GET /api/saved-searches/:searchId/runs/:runId`

```json
{
  "data": {
    "id": "9c1d…",
    "status": "complete",
    "trigger": "criteria_changed",
    "criteriaVersion": 3,
    "criteria": {
      "roles": ["backend engineer"],
      "location": "london",
      "workMode": "hybrid",
      "…": "…"
    },
    "requestedAt": "2026-12-02T09:14:00Z",
    "completedAt": "2026-12-02T09:14:02Z",
    "isLatest": true,
    "partialCoverage": false,
    "results": [
      {
        "rank": 1,
        "jobId": "6f1c…",
        "title": "Backend Engineer",
        "company": { "id": "0b6a…", "name": "Example Employer" },
        "fitSummary": "…",
        "reasons": ["…"],
        "missingInformation": ["salary"],
        "jobClosed": false,
        "application": { "status": "not_applied", "reviewState": "saved" }
      }
    ]
  }
}
```

- **Shape:** results use the same job shape as §3, plus `rank`, `jobClosed` and the user's `application` (or `null`).
- **Ineligible runs:** `superseded` and `failed` runs have no results.
- **History:** a historical run stays readable after newer runs complete.

## 6. Applications (V2)

`PUT /api/applications/:jobId`

```json
{ "status": "applied", "reviewState": "saved" }
```

- **Fields:** both are optional. `status` accepts `not_applied`, `applied`, `user_withdrew` and `company_rejected`. `reviewState` accepts `opened`, `saved` and `dismissed`. Unknown fields (e.g. scores) return `422`.
- **Creation:** creates the record if absent, with defaults `not_applied` and `opened`. The server sets `applied_at`.
- **Responses** include `jobClosed`.
- **Listing:** `GET /api/applications?status=applied&reviewState=saved&limit=20&cursor=…` pages the user's own records, ordered by `updated_at` desc, then `id`.

`POST /api/imports/saved-jobs` accepts `{ "jobIds": ["…"] }` (≤ 200):

- Unknown IDs are ignored.
- Each known job becomes an Application with `status = not_applied` and `review_state = saved`, unless one already exists. Existing records are never changed.
- Response: `{ "imported": n, "alreadySaved": n, "ignored": n }`.

## 7. Notifications and settings (V3)

- **`GET /api/notifications?unreadOnly=true`** lists the user's digests: date, search name and new-job count, with links to the run.
- **`PATCH /api/notifications/:notificationId`** takes `{ "read": true }`.
- **`GET`/`PATCH /api/settings`** reads and sets `{ "emailDigestsEnabled": boolean }`. Turning digests on requires a verified email (D33), otherwise `409 EMAIL_NOT_VERIFIED`.
- **Per-search alerts** are set with `alertsEnabled` on the SavedSearch.
- **`GET /api/unsubscribe?token=…`** takes a signed, single-purpose token from the email. It turns off that search's alerts and renders a confirmation page. Tokens never expose IDs in readable form.

## 8. Internal contracts (V3)

All payloads carry identifiers and control fields only: never criteria, profiles, descriptions, embeddings or email addresses. Workers reload state from PostgreSQL and check it before acting.

| Boundary                                      | Payload                             | Semantics                                                                                                                       |
| --------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Scheduler → starter Lambda                    | `{ scheduledTime }`                 | Derive `runDate` in Europe/London; start execution `daily-{runDate}`                                                            |
| Starter → Standard workflow                   | `{ runDate }`                       | Stable input; duplicate starts return the same execution                                                                        |
| Workflow → ingestion Lambda                   | `{ boardId, runDate }`              | One board; returns `{ boardId, outcome, jobsUpserted, jobsClosed }`                                                             |
| Workflow → embedding Lambda                   | `{ jobIds }` (≤ 50)                 | Loads inputs and the configured model; returns counts                                                                           |
| Workflow → matching Lambda                    | `{ savedSearchId, runDate }`        | Creates or resumes the run keyed `scheduled:{savedSearchId}:{runDate}`; returns `{ searchRunId, status, notificationEligible }` |
| `search-run-requests` queue → matching Lambda | `{ schemaVersion: 1, searchRunId }` | On-demand only; same service as above                                                                                           |
| Workflow / reconciler → `notifications` queue | `{ schemaVersion: 1, searchRunId }` | Scheduled, eligible runs only                                                                                                   |
| `notifications` queue → notification Lambda   | same                                | Rechecks eligibility; idempotent per search and London date                                                                     |

- **Retries.** Step Functions retries workflow tasks. SQS consumers report partial batch failures, and messages go to a DLQ after 5 receives.
- **Terminal outcomes.** Stale, paused or deleted work completes as a terminal business outcome (`superseded`, `suppressed`), not as an error.

## 9. Security rules for all endpoints

- **Input.** Validate every body, query string and message.
- **Outbound URLs.** No endpoint fetches a URL supplied by a client; boards come only from the catalogue. `applyUrl` values are `https:` on allow-listed provider or employer hosts.
- **Errors.** Stable messages that never include stack traces, SQL or provider responses.
- **Logs.** Include the request ID (and from V3 the run date, execution and run IDs). Never log IPs, emails, tokens, criteria text or profile text.

## 10. Contract artefact

Before each beta, generate an OpenAPI 3.1 document from the Zod schemas and test the examples above against the running routes.
