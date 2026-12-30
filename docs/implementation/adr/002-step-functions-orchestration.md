# ADR-002 — Step Functions instead of custom SQS workflow coordination

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D47 · **Supersedes:** D21 (coordinator Lambda, fetch/match/push queues, 30-minute sweeper)

## Context

The daily pipeline has dependent stages. Ingestion must finish, or reach a defined cutoff, before embeddings. Embeddings must finish before matching. Notifications go out only after matching. D21 planned a coordinator Lambda, three SQS queues, fixed time gaps (04:00/06:00 UTC) and a sweeper to recover lost work. That design hand-builds sequencing, fan-in, retries and progress tracking, and it can only infer completion from timing.

## Decision

- EventBridge Scheduler fires at 05:00 Europe/London. A thin starter converts the supplied scheduled timestamp to the stable London date and starts Standard as `daily-YYYY-MM-DD`. Standard named start semantics absorb duplicate schedule deliveries.
- Stage A ingests providers with controlled Inline Maps. A2 processes database-selected embedding batches. B executes one full search per Inline Map iteration. An eligible completion publishes to notification SQS. A bounded end pass recovers unresolved publications.
- Standard owns sequencing, retries, exceptions and completion. Use per-task catch and backoff, bounded stage cutoffs and compact ID payloads. Continue after isolated board/embedding failures and a flagged provider outage with relevant coverage and fallback. Surface unrecoverable failures in CloudWatch. See the [technical design for cutoffs](../01_Technical_Design_Document.md#daily-processing-and-failure-cutoffs).
- On-demand matching and independent notification delivery use SQS with DLQs. A durable SearchRun permits publication recovery. This does not coordinate stage completion. Execution history, board state and CloudWatch suffice before considering IngestionRun.
- Paginate for the 256 KiB payload limit and budget measured history events, including retries, below the 25,000-event limit. Start with concurrency below the 40-iteration Inline Map ceiling and respect provider and database capacity. See [deployment and recovery](../08_Deployment_and_CICD_Plan.md).

## Alternatives

- **SQS chain with coordinator and sweeper (D21).** Cheaper per transition, but completion is guessed from time gaps and recovery is hand-built. Superseded.
- **Express Workflows.** Cheaper, but the 5-minute limit and missing execution history fit a long daily batch badly. Rejected.
- **Distributed Map now.** Unnecessary at beta scale and adds S3 and child-execution complexity. Deferred.

## Trade-offs

- Adds Step Functions to the stack: Terraform, IAM, a state-machine definition to test.
- More AWS lock-in at the orchestration layer. This is acceptable because business logic stays portable.
- Per-transition cost grows with saved searches. Watched through the budget alarms.

## Revisit when

- Measured execution history, capacity or completion time approaches the beta guardrails.
- Step Functions cost exceeds about 20% of the monthly budget.
