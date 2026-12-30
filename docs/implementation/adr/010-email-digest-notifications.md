# ADR-010 — Daily email digests per SavedSearch

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D54 · **Amends:** D07 (timing and channel), D25 (no alert emails)

## Context

D25 allowed only push and in-app alerts. Web push needs service workers, per-device subscriptions and browser support, and iOS support is limited. The owner chose email digests: they reach opted-in users with verified addresses, and Resend is the planned provider for auth email (D32).

## Decision

- An opted-in active SavedSearch can receive one email digest per London date from a current scheduled run. On-demand results have no digest. Use the same delivery record for in-app history.
- The notification worker rechecks versions, active state, verified email, preferences, latest pointer and date. Compare against the previous complete scheduled shortlist and accepted digest history within retention. Exclude closed, stale, dismissed and already-applied-to jobs. Suppress an empty digest.
- A durable slot is unique per search, London date and channel. Save the chosen Job IDs and stable provider key before sending. Retry known-safe failures using SQS and the same persisted identity. Reconcile an ambiguous acceptance before resending, and flag uncertain outcomes when the provider's deduplication window has expired. Search results survive dispatch or delivery failure.
- Show useful titles, employer and links, and include clear opt-out and preference controls in email. Verify the digest provider and its idempotency window before enabling sending. See the [delivery policy](../01_Technical_Design_Document.md#notification-delivery).

## Alternatives

- **Push and in-app only (D25).** No email cost, but weaker reach and more client complexity. Superseded.
- **One digest per user across all searches.** Fewer emails, cheaper, but it mixes searches. Kept as an option if email volume becomes a cost problem.

## Trade-offs

- Email volume grows with active searches. Check provider sending limits and budget before inviting testers.
- Email adds deliverability work: SPF, DKIM and DMARC, plus bounce and complaint handling.

## Revisit when

- Email cost threatens the budget: switch to one digest per user.
- Users ask for push.
