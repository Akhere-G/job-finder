# 04 — Database Schema & Data Model

**Status:** Canonical · **Decisions:** [README](README.md), [ADRs](adr/README.md) · **Database:** Neon PostgreSQL 17, `aws-eu-west-2` (D02) · **ORM:** Drizzle with committed migrations · **Diagram:** [ERD](02_System_Architecture_Diagrams.md)

Tables are added in the version that first needs them (YAGNI). Every migration is reviewed before it is applied. The V1 schema lives in `db/` (`enums.ts`, `employer-schema.ts`, `job-schema.ts`, relations in `schema.ts`); migrations are generated with `npm run db:generate` into the folder set by `out` in `drizzle.config.ts`.

## 1. Conventions

- **IDs:** `uuid` primary keys, default `gen_random_uuid()` (D04). Join tables use composite primary keys.
- **Names:** tables plural snake_case; TypeScript uses camelCase for the same names. Employers are `employers` and their boards `employer_boards` (D55).
- **Time:** `timestamptz` everywhere. A scheduled run's or digest's London date is a `date` column (`run_date`, `digest_date`).
- **Money:** whole units as `integer`; currency ISO 4217 `char(3)`; period `salary_period` enum. No conversion (D29).
- **Unknowns:** nullable columns or explicit `unknown`/`unspecified` values, never placeholders like `0`. A confirmed "no" (e.g. `visa_sponsorship = false`) means something different from NULL.
- **Deletion:** user-owned rows cascade from the user. Shared rows (`employers`, `employer_boards`, `jobs`) are never deleted by user deletion. Job metadata is kept; descriptions and embeddings follow retention (§9).

### Enums

| Enum                   | Values                                                                     | From                                             |
| ---------------------- | -------------------------------------------------------------------------- | ------------------------------------------------ |
| `provider`             | `greenhouse`, `lever`, `ashby`                                             | V1                                               |
| `work_mode`            | `remote`, `hybrid`, `in_office`, `unspecified`                             | V1                                               |
| `location_scope`       | `uk`, `remote_uk_eligible`, `non_uk`, `unknown`                            | V1                                               |
| `salary_period`        | `year`, `day`, `hour`                                                      | V1                                               |
| `fetch_status`         | `ok`, `error`                                                              | V1                                               |
| `seniority`            | `intern`, `junior`, `mid`, `senior`, `lead`, `unknown`                     | V1 (classified from title; `unknown` by default) |
| `employment_type`      | `permanent`, `contract`, `unknown`                                         | V1.5                                             |
| `company_size_band`    | `micro`, `small`, `medium`, `large`, `unknown`                             | V1.5                                             |
| `saved_search_status`  | `active`, `paused`, `archived`                                             | V2                                               |
| `search_run_trigger`   | `created`, `criteria_changed`, `on_demand`, `profile_changed`, `scheduled` | V2 (`profile_changed`, `scheduled` used from V3) |
| `search_run_status`    | `pending`, `running`, `complete`, `failed`, `superseded`                   | V2                                               |
| `scoring_method`       | `rules`, `hybrid`                                                          | V2 (`hybrid` from V3)                            |
| `application_status`   | `not_applied`, `applied`, `user_withdrew`, `company_rejected`              | V2                                               |
| `review_state`         | `opened`, `saved`, `dismissed`                                             | V2                                               |
| `delivery_status`      | `pending`, `sent`, `failed`, `suppressed`                                  | V3                                               |
| `notification_channel` | `email`                                                                    | V3                                               |

The API writes work mode as `in-office`; the database stores `in_office`. This mapping lives in the domain module.

## 2. V1 tables — catalogue and jobs

### `employers` (Employer)

| Column                 | Type        | Constraints                                                                  |
| ---------------------- | ----------- | ---------------------------------------------------------------------------- |
| id                     | uuid        | PK                                                                           |
| name                   | text        | NOT NULL                                                                     |
| website_url            | text        | nullable (scheme not constrained in the database; owner decision 2026-12-02) |
| created_at, updated_at | timestamptz | NOT NULL                                                                     |

### `employer_boards` (EmployerBoard)

| Column                   | Type           | Constraints                                                                                |
| ------------------------ | -------------- | ------------------------------------------------------------------------------------------ |
| id                       | uuid           | PK                                                                                         |
| employer_id              | uuid           | FK `employers` ON DELETE RESTRICT, NOT NULL                                                |
| provider                 | `provider`     | NOT NULL                                                                                   |
| region                   | text           | NOT NULL default `'global'`; provider endpoint region where it matters                     |
| board_token              | text           | NOT NULL (format not constrained in the database; boards come only from the reviewed seed) |
| active                   | boolean        | NOT NULL default true; `false` stops fetching without deleting history                     |
| disabled_reason          | text           | nullable; set when `active = false`: `failing`, `retired`, `removed_on_request`            |
| last_attempt_at          | timestamptz    | nullable; time of the latest attempt, successful or not                                    |
| last_successful_fetch_at | timestamptz    | nullable; last **successful** complete fetch (24-hour freshness, D15)                      |
| last_fetch_status        | `fetch_status` | nullable; outcome of the latest attempt                                                    |
| last_fetch_error         | text           | nullable, sanitised, no secrets                                                            |
| consecutive_failures     | integer        | NOT NULL default 0                                                                         |
| fetch_lease_expires_at   | timestamptz    | nullable                                                                                   |
| fetch_lease_token        | uuid           | nullable; fencing token checked when committing a fetch                                    |
| created_at, updated_at   | timestamptz    | NOT NULL                                                                                   |

UNIQUE (`provider`, `region`, `board_token`); index (`employer_id`). Boards come only from the reviewed seed ([catalogue](12_Employer_Catalogue.md)).

### `jobs`

| Column                      | Type             | Constraints                                                                                   |
| --------------------------- | ---------------- | --------------------------------------------------------------------------------------------- |
| id                          | uuid             | PK                                                                                            |
| board_id                    | uuid             | FK `employer_boards`, NOT NULL; the job's employer is read through its board                  |
| external_source             | `provider`       | NOT NULL                                                                                      |
| external_id                 | text             | NOT NULL                                                                                      |
| title                       | text             | NOT NULL                                                                                      |
| seniority                   | `seniority`      | NOT NULL default `unknown`                                                                    |
| location_text               | text             | nullable; as published                                                                        |
| location_scope              | `location_scope` | NOT NULL default `unknown` (D05)                                                              |
| location_places             | text[]           | NOT NULL default `{}`                                                                         |
| work_mode                   | `work_mode`      | NOT NULL default `unspecified`                                                                |
| salary_min, salary_max      | integer          | nullable; CHECK `salary_min <= salary_max`                                                    |
| salary_currency             | char(3)          | NOT NULL when either salary is set                                                            |
| salary_period               | `salary_period`  | NOT NULL when either salary is set                                                            |
| description                 | text             | sanitised plain text; nullable (cleared by retention)                                         |
| apply_url                   | text             | NOT NULL; `https:` and the host allow-list are enforced in application code, not the database |
| posted_at                   | timestamptz      | nullable                                                                                      |
| first_seen_at, last_seen_at | timestamptz      | NOT NULL                                                                                      |
| closed_at                   | timestamptz      | set when missing from a complete snapshot; cleared if the job reappears                       |
| content_hash                | text             | NOT NULL; 64-character hex SHA-256 (D43)                                                      |
| content_changed_at          | timestamptz      | NOT NULL; first seen, hash change or reopen                                                   |
| created_at, updated_at      | timestamptz      | NOT NULL                                                                                      |

UNIQUE (`external_source`, `external_id`); partial index (`board_id`) WHERE `closed_at IS NULL`.

Only tech titles are stored (D60). A stored non-tech job is deleted once nothing (application, job match, digest job) references it; a referenced one is closed and kept.

Rate-limit counters are not stored in PostgreSQL; they live in Upstash Ratelimit (D11, D58).

## 3. V1.5 additions

`jobs.employment_type` (`employment_type`, default `unknown`), `jobs.visa_sponsorship` (boolean, nullable); `employers.size_band` (`company_size_band`, default `unknown`), `employers.industry` (text, nullable, curated). Values come only from source data or the curated catalogue, never inferred.

## 4. V2 tables — accounts, searches and runs

### Better Auth tables

`users`, `sessions`, `accounts`, `verifications`, generated by the Better Auth CLI for the pinned version with the Drizzle adapter and UUID IDs. Extra user fields: `first_name`, `last_name` (nullable). From V3: `email_digests_enabled` boolean NOT NULL default false.

### `profiles`

The candidate's professional background, not their target role.

| Column                 | Type        | Constraints                                                        |
| ---------------------- | ----------- | ------------------------------------------------------------------ |
| user_id                | uuid        | PK, FK `users` ON DELETE CASCADE                                   |
| summary                | text        | nullable, ≤ 1,000 characters                                       |
| skills                 | text[]      | NOT NULL default `{}`; ≤ 30                                        |
| years_experience       | smallint    | nullable, CHECK 0–50                                               |
| version                | integer     | NOT NULL default 1; increases when summary, skills or years change |
| timezone               | text        | NOT NULL default `Europe/London`                                   |
| onboarded_at           | timestamptz | nullable; set once (D31)                                           |
| created_at, updated_at | timestamptz | NOT NULL                                                           |

V5 may add work experience, education, qualifications and CV text after evidence (Phase 8).

### `saved_searches`

| Column                 | Type                  | Constraints                                              |
| ---------------------- | --------------------- | -------------------------------------------------------- |
| id                     | uuid                  | PK; stable for the search's life                         |
| user_id                | uuid                  | FK `users` ON DELETE CASCADE, NOT NULL                   |
| name                   | text                  | NOT NULL, 1–80 characters (D06)                          |
| criteria               | jsonb                 | NOT NULL; canonical, validated by the shared schema (§8) |
| criteria_hash          | char(64)              | NOT NULL                                                 |
| criteria_version       | integer               | NOT NULL default 1, CHECK ≥ 1 (D42)                      |
| status                 | `saved_search_status` | NOT NULL default `active`                                |
| alerts_enabled         | boolean               | NOT NULL default false; used from V3                     |
| latest_search_run_id   | uuid                  | FK `search_runs` ON DELETE SET NULL; nullable            |
| created_at, updated_at | timestamptz           | NOT NULL                                                 |

Index (`user_id`, `status`); index (`status`) WHERE `status = 'active'`. Any number of active searches per user (D50).

### `search_runs`

| Column                        | Type                 | Constraints                                                                      |
| ----------------------------- | -------------------- | -------------------------------------------------------------------------------- |
| id                            | uuid                 | PK                                                                               |
| saved_search_id               | uuid                 | FK `saved_searches` ON DELETE CASCADE, NOT NULL                                  |
| trigger                       | `search_run_trigger` | NOT NULL                                                                         |
| idempotency_key               | text                 | NOT NULL, UNIQUE (`scheduled:{searchId}:{date}` or `on-demand:{searchId}:{key}`) |
| run_date                      | date                 | nullable; London date for scheduled runs                                         |
| criteria_version              | integer              | NOT NULL                                                                         |
| criteria_snapshot             | jsonb                | NOT NULL; canonical criteria including `schemaVersion`                           |
| profile_version               | integer              | nullable                                                                         |
| scoring_method                | `scoring_method`     | nullable until complete                                                          |
| scoring_version               | text                 | nullable until complete                                                          |
| status                        | `search_run_status`  | NOT NULL default `pending`                                                       |
| lease_expires_at              | timestamptz          | nullable                                                                         |
| candidate_count, result_count | integer              | nullable until complete                                                          |
| partial_coverage              | boolean              | NOT NULL default false                                                           |
| error_code                    | text                 | nullable, sanitised                                                              |
| requested_at                  | timestamptz          | NOT NULL default `now()`                                                         |
| started_at, completed_at      | timestamptz          | nullable                                                                         |

Index (`saved_search_id`, `requested_at` DESC); index (`status`, `lease_expires_at`) WHERE `status IN ('pending','running')`. `latest_search_run_id` must reference a `complete` run of the same search; the service checks this inside the completion transaction (D57).

### `job_matches`

| Column              | Type        | Constraints                                       |
| ------------------- | ----------- | ------------------------------------------------- |
| search_run_id       | uuid        | FK `search_runs` ON DELETE CASCADE                |
| job_id              | uuid        | FK `jobs` ON DELETE RESTRICT                      |
| rank                | smallint    | NOT NULL, CHECK ≥ 1                               |
| final_score         | smallint    | NOT NULL, CHECK 0–100; ordering only (D17)        |
| score_breakdown     | jsonb       | nullable                                          |
| reasons             | text[]      | NOT NULL                                          |
| missing_information | text[]      | NOT NULL                                          |
| seen_at             | timestamptz | nullable; set when the user opens it (V3 Signals) |
| created_at          | timestamptz | NOT NULL                                          |

PK (`search_run_id`, `job_id`); UNIQUE (`search_run_id`, `rank`); index (`job_id`). Inserted only in the run's completion transaction; never changed afterwards except `seen_at`.

### `applications`

The user's own record of a job (D16). Created only when the user acts.

| Column                 | Type                 | Constraints                                 |
| ---------------------- | -------------------- | ------------------------------------------- |
| id                     | uuid                 | PK                                          |
| user_id                | uuid                 | FK `users` ON DELETE CASCADE, NOT NULL      |
| job_id                 | uuid                 | FK `jobs` ON DELETE RESTRICT, NOT NULL      |
| status                 | `application_status` | NOT NULL default `not_applied`              |
| review_state           | `review_state`       | NOT NULL default `opened`                   |
| applied_at             | timestamptz          | nullable; set when status becomes `applied` |
| status_changed_at      | timestamptz          | NOT NULL                                    |
| created_at, updated_at | timestamptz          | NOT NULL                                    |

UNIQUE (`user_id`, `job_id`); index (`user_id`, `status`); index (`user_id`, `review_state`, `updated_at` DESC); index (`job_id`). No scores, no run or search references.

### `user_activity_days` (D35)

PK (`user_id` FK CASCADE, `day` date). One row per user per UTC day with an authenticated request. Deleted after 90 days.

## 5. Application status rules (D16)

| Status             | Meaning                                  | Set by              |
| ------------------ | ---------------------------------------- | ------------------- |
| `not_applied`      | Saved, dismissed or tracked, not applied | Default on creation |
| `applied`          | User says they applied                   | User                |
| `user_withdrew`    | User withdrew                            | User                |
| `company_rejected` | Employer rejected the user               | User                |

Statuses change only by user action, in any order, with undo. `review_state` changes `opened ↔ saved | dismissed`. `dismissed` hides the job from the user's current results and digests across all searches. "Role closed" comes from `jobs.closed_at`. Transitions live in one domain function.

## 6. V3 additions — embeddings and digests

### Embedding columns (pgvector, ADR-003)

`N` is 1024 (D09: Titan Text Embeddings V2). The `vector` columns are added by the T12.2 migration.

| Table            | Columns                                                                                                                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jobs`           | `embedding_input_hash` char(64) NOT NULL (hash of title, location and description), `embedding vector(N)` nullable, `embedded_input_hash` char(64) nullable, `embedding_model` text nullable, `embedded_at` timestamptz nullable |
| `profiles`       | `embedding_input_hash`, `embedding`, `embedded_input_hash`, `embedding_model`, `embedded_at` (same meaning)                                                                                                                      |
| `saved_searches` | `embedding_input_hash`, `embedding`, `embedded_input_hash`, `embedding_model`, `embedded_at` for the target-role text (roles, skills, seniority)                                                                                 |

- **A valid embedding** has `embedded_input_hash = embedding_input_hash` and `embedding_model` equal to the configured model. Only valid embeddings are used in retrieval.
- **Writes are conditional:** `UPDATE … SET embedding = $v, embedded_input_hash = $h … WHERE id = $id AND embedding_input_hash = $h`. A stale task updates nothing.
- **Index:** no ANN index at first; exact search over filtered candidates. Add HNSW past about 100,000 embedded open jobs (Phase 8). Move vectors to their own tables only if row width becomes a measured problem.

### `notifications`

| Column          | Type        | Constraints                                     |
| --------------- | ----------- | ----------------------------------------------- |
| id              | uuid        | PK                                              |
| user_id         | uuid        | FK `users` ON DELETE CASCADE, NOT NULL          |
| saved_search_id | uuid        | FK `saved_searches` ON DELETE CASCADE, NOT NULL |
| search_run_id   | uuid        | FK `search_runs` ON DELETE SET NULL             |
| digest_date     | date        | NOT NULL (London)                               |
| read_at         | timestamptz | nullable                                        |
| created_at      | timestamptz | NOT NULL                                        |

UNIQUE (`saved_search_id`, `digest_date`).

### `notification_jobs`

PK (`notification_id` FK CASCADE, `job_id` FK RESTRICT). The jobs included in a digest. Used to avoid notifying about the same job twice for a search.

### `notification_deliveries`

| Column                 | Type                   | Constraints                                    |
| ---------------------- | ---------------------- | ---------------------------------------------- |
| id                     | uuid                   | PK; also the provider idempotency key          |
| notification_id        | uuid                   | FK `notifications` ON DELETE CASCADE, NOT NULL |
| channel                | `notification_channel` | NOT NULL                                       |
| status                 | `delivery_status`      | NOT NULL default `pending`                     |
| attempts               | smallint               | NOT NULL default 0                             |
| provider_message_id    | text                   | nullable                                       |
| last_error_code        | text                   | nullable, sanitised                            |
| sent_at                | timestamptz            | nullable                                       |
| created_at, updated_at | timestamptz            | NOT NULL                                       |

UNIQUE (`notification_id`, `channel`).

## 7. V4 additions

Data export uses existing tables. No new tables are planned.

## 8. Canonical criteria and hash (shared code from V1, stored from V2)

```ts
type SearchCriteria = {
  schemaVersion: 1;
  roles: string[]; // lowercased, trimmed, deduplicated, sorted; 1–5
  location: UkLocationKey; // fixed list (D05)
  workMode: "remote" | "hybrid" | "in-office" | "unspecified";
  yearsExperience: number | null;
  minSalary: number | null;
  salaryPeriod: "year" | "day" | "hour" | null;
  salaryCurrency: "GBP" | "EUR" | "USD" | null;
  skills: string[]; // lowercased, trimmed, deduplicated, sorted; ≤ 15
};
```

- **V1.5** adds optional `employmentType`, `industries`, `companySizes`, `visaSponsorshipRequired` and a `mustHave` list naming which of them are mandatory, with `schemaVersion: 2`.
- **The hash** is `SHA-256(stable JSON of canonical criteria)`. It excludes user ID, name and alert settings, and is used only to detect changes (D42, ADR-008).

## 9. Retention (D44)

| Data                                                            | Rule                                                             | From                                        |
| --------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------- |
| `jobs` metadata                                                 | Kept                                                             | V1                                          |
| `jobs.description` and embedding                                | Cleared 90 days after `closed_at`                                | V3 (daily cleanup)                          |
| `search_runs` and `job_matches`                                 | Deleted after 90 days, except each search's latest completed run | V2 (cleanup in V3; volumes are tiny before) |
| `notifications`, `notification_jobs`, `notification_deliveries` | Deleted after 90 days                                            | V3                                          |
| All user-owned rows                                             | Deleted on account deletion                                      | V2                                          |

## 10. Migration order

1. **V1:** employers → employer_boards → jobs.
2. **V1.5:** additive nullable columns.
3. **V2:** Better Auth tables → profiles → saved_searches → search_runs → `saved_searches.latest_search_run_id` FK → job_matches → applications → user_activity_days.
4. **V3:** pgvector extension → embedding columns → `users.email_digests_enabled` → notifications → notification_jobs → notification_deliveries.

Use expand–migrate–contract for any change to existing columns. Test migrations from empty and from the previous version's schema before each release.

**Transactions wrap:**

- a board's upserts and closures;
- run creation with the change that triggers it (a criteria edit, onboarding);
- run completion with its JobMatches and latest-pointer update;
- a notification with its jobs and delivery row.
