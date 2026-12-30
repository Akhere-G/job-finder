# ADR-005 — Stable SavedSearch identities with versioned execution snapshots

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D50 · **Supersedes:** D39 (one active search per user; "Save as new search" after profile edits) · **Amends:** D42

## Context

Users keep several independent searches (for example "Backend in London" and "Platform, remote"). They edit them over time and expect history to survive. D39 allowed only one active search and created a new search after profile edits, which scattered history and made notifications and foreign keys harder to follow.

## Decision

- **Stable ID.** A SavedSearch keeps the same ID for its whole life (from V2).
- **Status.** `active`, `paused` or `archived`. A user can have **any number of active searches**, and creating one never deactivates others. Only `active` searches run on schedule (V3) or send digests. Archived searches are hidden from the main list but keep their history.
- **Criteria edits.** Editing criteria updates the row. When the canonical criteria hash changes, `criteria_version` increases in the same transaction (D42), and a run is created in that transaction. Renaming or toggling alerts doesn't change the version.
- **Run snapshots.** Every SearchRun stores `criteria_snapshot`, `criteria_version`, `profile_version` and `scoring_version`.
- **Stale runs.** A run completes only if, under a row lock, the search is still `active` and both versions still match. Otherwise it becomes `superseded`. A pause followed by a resume creates a new run with a newer `requested_at`, and the latest pointer only moves forward by `requested_at`, so a separate lifecycle generation is not needed (D57).
- **Profile edits.** They increase `profiles.version` when matching-relevant fields change. From V3 they create a run for each active search; in V2 the rules scorer doesn't use the Profile. They never create or replace SavedSearches.
- **No claim of exact reproducibility.** Job content, embeddings and the catalogue change, and old profile contents are not kept. A historical run shows its stored results and the criteria it used.

## Alternatives

- **A new SavedSearch row per change.** Breaks identity, notification history and the user's mental model. Rejected.
- **A `saved_search_revisions` table.** Full audit trail, but the run snapshots already record what each execution used. Deferred.

## Trade-offs

- The current criteria live only on the SavedSearch. Older criteria survive only inside run snapshots, which follow the run retention policy.

## Revisit when

- Users need to view or restore earlier versions of a search independently of runs.
