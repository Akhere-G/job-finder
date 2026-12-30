# ADR-007 — JobMatches are separate from Applications

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D16, D52

## Context

The original design created an Application for every recommended job, using system statuses (`pending`, `ranked`, `expired`, `error`). It mixed what the system suggested with what the user did. It also left a single `match_score` per user and job, which is ambiguous when two searches score the same job differently.

## Decision

- A **JobMatch** is the system's recommendation within one SearchRun (ADR-006).
- An **Application** is the user's own record of a job: at most one per user and job (UNIQUE `user_id`, `job_id`). It is created only when the user acts: save, dismiss, set a status or import.
  - Statuses: `not_applied`, `applied`, `user_withdrew`, `company_rejected`, all set by the user.
  - Review state: `opened`, `saved`, `dismissed`.
- Applications hold **no scores and no references** to SearchRuns or SavedSearches. Editing, pausing, archiving or deleting a SavedSearch never changes an Application.
- "Role closed" is shown from `jobs.closed_at`. The pipeline never writes Applications.
- Current recommendations hide dismissed jobs. Digests also exclude jobs the user has applied to.

## Alternatives

- **One table for both (original D16).** Simpler at first, but it creates rows the user never asked for, and its scores are ambiguous. Superseded.

## Trade-offs

- Screens that show recommendations join JobMatches with the user's Applications to show saved or dismissed state.

## Revisit when

- Product research shows users want per-search triage (for example, dismissing a job in one search only).
