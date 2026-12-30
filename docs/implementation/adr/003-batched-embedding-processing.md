# ADR-003 — Batched, database-driven embedding processing

**Status:** Accepted · **Date:** 1 December 2026 · **Register:** D48 · **Related:** D08, D09

## Context

V1 semantic matching uses job and Profile embeddings. A desired-role vector may be evaluated separately. Jobs change daily; most don't. Embedding every job every day, or sending an event per ingested job, wastes money and adds a queue for no benefit.

## Decision

- **From V3.** No embeddings exist before V3 (D08).
- **Selection.** PostgreSQL selects open jobs whose embedding is missing, or whose `embedded_input_hash` or `embedding_model` differs from the job's current `embedding_input_hash` and the configured model. Step Functions passes ID batches (default 50) through an inline Map with a daily maximum.
- **Conditional writes.** `UPDATE … WHERE id = $id AND embedding_input_hash = $embeddedHash`. A task whose input changed meanwhile writes nothing, so no claim lease is needed. Two concurrent tasks for the same job can at worst embed it twice, which is a small cost and not a correctness problem (D57).
- **Failures.** A failed batch writes nothing, and its jobs stay eligible for the next run.
- **Valid embeddings only.** Retrieval uses only rows where the hashes match and the model is current. Other jobs go to the structured candidate path (ADR-009).
- **Profile and search embeddings** follow the same rules and are created or refreshed by the matching service before retrieval. Career text sent to the provider contains no names or contact details.

## Alternatives

- **Embed inside the ingestion Lambda.** Couples ingestion to the AI provider; a provider outage would fail ingestion. Rejected.
- **One SQS event per changed job.** Many tiny messages, duplicates to handle, and no gain over a database query. Rejected.

## Trade-offs

- New jobs become semantically searchable only after the embedding stage of the next daily run. Until then they are eligible through the structured retrieval path.
- A model change re-embeds the whole open catalogue. The daily maximum spreads this over several days.

## Revisit when

- Embedding volume exceeds what one daily stage can process.
- A cheaper model or a self-hosted embedder becomes viable.
