# Architecture Decision Records

**Status:** Canonical. Each ADR explains one architectural decision: context, decision, alternatives, trade-offs and when to revisit it. The decision register (`../README.md`) holds the one-line summary (Dnn) and links here. If an ADR and a spec disagree, the ADR and the register win and the spec is a bug.

| ADR                                                         | Title                                                              | Status (applies from)                                          | Register                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------- | -------------------------------- |
| [001](001-global-vacancy-ingestion.md)                      | Global vacancy ingestion instead of external searches per user     | Accepted (V1+)                                                 | D15, D46                         |
| [002](002-step-functions-orchestration.md)                  | Step Functions instead of custom SQS workflow coordination         | Accepted (V3)                                                  | D47 (supersedes D21)             |
| [003](003-batched-embedding-processing.md)                  | Batched, database-driven embedding processing                      | Accepted (V3)                                                  | D48                              |
| [004](004-single-worker-saved-search-execution.md)          | One worker executes one complete SavedSearch                       | Accepted (V2+)                                                 | D49, D57                         |
| [005](005-stable-saved-searches-versioned-runs.md)          | Stable SavedSearch identities with versioned execution snapshots   | Accepted (V2+)                                                 | D50 (supersedes D39, amends D42) |
| [006](006-search-run-specific-job-matches.md)               | JobMatches belong to a SearchRun                                   | Accepted (V2+)                                                 | D51 (supersedes D40, D41)        |
| [007](007-job-matches-separate-from-applications.md)        | JobMatches are separate from Applications                          | Accepted (V2+)                                                 | D16, D52                         |
| [008](008-defer-shared-search-definitions.md)               | Defer shared SearchDefinitions and cross-user search deduplication | Accepted                                                       | D56                              |
| [009](009-deterministic-and-semantic-ranking-before-llm.md) | Deterministic and semantic ranking before LLM reranking            | Accepted (V3, LLM V5)                                          | D53 (amends D14, supersedes D45) |
| [010](010-email-digest-notifications.md)                    | Daily email digests per SavedSearch                                | Accepted (V3)                                                  | D54 (amends D07, D25)            |
| [011](011-cv-extraction-model.md)                           | CV criteria extraction with an in-region Bedrock model             | Accepted (V3.5), conditional on the model check and evaluation | D62                              |

History: the [intermediate architecture review](../../plans/architecture-review-2026-12.md) contains the earlier D40–D45 rationale. The current register describes which parts were retained or replaced.
