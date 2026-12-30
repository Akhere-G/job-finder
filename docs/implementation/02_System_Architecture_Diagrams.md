# 02 — System Architecture Diagrams

**Status:** Canonical · **Decisions:** [README](README.md), [ADRs](adr/README.md) · **Legend:** solid arrows are synchronous calls; dashed arrows are asynchronous. Components are labelled with the version that introduces them. The original PNG is historical.

## 1. High-level architecture

```mermaid
flowchart TB
    U[Guest or signed-in user]
    WEB[Next.js UI + route handlers<br/>Cloud Run europe-west1 · V1]
    AUTH[Better Auth · V2]
    DB[(Neon PostgreSQL aws-eu-west-2<br/>pgvector · V3)]
    ATS[Greenhouse / Lever / Ashby]
    SCHED[EventBridge Scheduler<br/>05:00 Europe/London · V3]
    SFN[Step Functions Standard<br/>daily workflow · V3]
    ING[Ingestion Lambda · V3]
    EMB[Embedding Lambda · V3]
    MATCH[Matching Lambda · V3]
    RQ[[SQS search-run-requests + DLQ · V3]]
    NQ[[SQS notifications + DLQ · V3]]
    NOTIFY[Notification Lambda · V3]
    AI[Embedding provider · V3]
    MAIL[Resend email · V2 auth, V3 digests]
    U --> WEB
    WEB <--> DB
    WEB -->|V1–V2: stale boards only| ATS
    WEB --> AUTH --> DB
    WEB -.V3 run now.-> RQ --> MATCH
    SCHED --> SFN
    SFN --> ING --> ATS
    ING --> DB
    SFN --> EMB --> AI
    EMB --> DB
    SFN --> MATCH
    MATCH <--> DB
    MATCH -.-> AI
    SFN -.eligible runs.-> NQ --> NOTIFY
    NOTIFY <--> DB
    NOTIFY --> MAIL -.email.-> U
```

The same TypeScript services run in the web app (V1–V2) and in the Lambdas (V3+). Lambdas connect to Neon with the pooled connection string. From V3 the web app's only AWS permission is `sqs:SendMessage` on `search-run-requests`, through federated credentials.

## 2. V1 guest search with per-board cache

```mermaid
sequenceDiagram
    actor Guest
    participant UI as Next.js UI (/search → /jobs)
    participant API as POST /api/search
    participant DB as PostgreSQL
    participant ATS as ATS adapters
    Guest->>UI: Submit criteria
    UI->>API: POST /api/search
    API->>API: Validate + rate limit (hashed IP)
    API->>DB: Active boards with last_successful_fetch_at
    alt All boards fresh
        Note over API,DB: No provider calls
    else Some boards stale (V1–V2 only)
        API->>DB: Claim stale boards (lease + token)
        API->>ATS: Fetch in parallel (12 s deadline)
        ATS-->>API: Complete board snapshots
        API->>DB: Upsert, close missing, record status (per board, fenced)
    end
    API->>DB: Open jobs from active boards
    API->>API: Hard filters + rules scorer → top N
    API-->>UI: Results + freshness + partial coverage
```

## 3. Daily Step Functions workflow (V3)

```mermaid
flowchart TD
    S[Scheduler 05:00 London] --> ST[Starter: runDate, execution daily-runDate]
    ST --> P[PrepareRun: list boards by provider, fail pending runs older than 1 h]
    P --> A{IngestBoards: parallel}
    A --> AG[Greenhouse Map · max 4]
    A --> AL[Lever Map · max 4]
    A --> AA[Ashby Map · max 4]
    AG & AL & AA --> E[EvaluateIngestion: outage flag + metrics]
    E --> L2[ListEmbeddingBatches]
    L2 --> M2[EmbedJobs Map · batches of 50 · max 2]
    M2 --> L3[ListActiveSearches]
    L3 --> M3[MatchSavedSearches Map · one search per item · max 10]
    M3 --> R[ReconcileNotifications]
    R --> SUM[Summarise: metrics + logs]
    subgraph Item[Each MatchSavedSearches item]
      MI[Matching Lambda] --> C{notificationEligible?}
      C -->|yes| Q[SQS SendMessage to notifications]
      C -->|no| D[Done]
    end
    M3 -.-> Item
```

Every task has `Retry` (exponential backoff with jitter) and `Catch`. A caught failure is recorded and its stage continues (`01` §7).

## 4. Ingestion and embedding generation (V3)

```mermaid
sequenceDiagram
    participant SFN as Step Functions
    participant ING as Ingestion Lambda
    participant ATS as Provider
    participant DB as PostgreSQL
    participant EMB as Embedding Lambda
    participant AI as Embedding provider
    SFN->>ING: { boardId, runDate }
    ING->>DB: Claim board lease (skip if already fetched today)
    ING->>ATS: Fetch every page
    alt Complete, valid snapshot
        ING->>DB: One txn: upsert, hashes, last_seen, close missing, reset failures (lease token checked)
    else Failure or truncated
        ING->>DB: Record error, consecutive_failures + 1, keep jobs
    end
    SFN->>DB: Select jobs needing embeddings
    SFN->>EMB: { jobIds } × batches
    EMB->>DB: Load inputs + hashes
    EMB->>AI: Embed batch
    EMB->>DB: UPDATE … WHERE embedding_input_hash = embedded hash
```

## 5. Personalised SavedSearch execution (V2 in-process, V3 Lambda)

```mermaid
flowchart TD
    Start[executeSearchRun runId] --> Claim{Claim run: pending or lease expired?}
    Claim -->|no| Exit[Exit: already handled]
    Claim -->|yes| Load[Load SavedSearch, Profile, versions]
    Load --> Emb[V3: ensure Profile and search embeddings]
    Emb --> Cand[SQL hard filters + candidates<br/>V2: all filtered · V3: ≤ 80 vector + ≤ 20 structured]
    Cand --> Score[Rules V2 · hybrid V3 → top 10–20]
    Score --> Lock[Lock SavedSearch row]
    Lock --> Check{Still active and versions unchanged?}
    Check -->|no| Sup[Mark superseded, store nothing]
    Check -->|yes| Commit[Insert JobMatches, complete run, move latest pointer if newer]
    Commit --> Ret[Return runId, status, notificationEligible]
```

## 6. Entity relationships

```mermaid
erDiagram
    EMPLOYERS ||--o{ EMPLOYER_BOARDS : has
    EMPLOYER_BOARDS ||--o{ JOBS : lists
    USERS ||--|| PROFILES : has
    USERS ||--o{ SAVED_SEARCHES : owns
    SAVED_SEARCHES ||--o{ SEARCH_RUNS : executes
    SAVED_SEARCHES |o--o| SEARCH_RUNS : "latest run"
    SEARCH_RUNS ||--o{ JOB_MATCHES : selects
    JOBS ||--o{ JOB_MATCHES : "recommended in"
    USERS ||--o{ APPLICATIONS : tracks
    JOBS ||--o{ APPLICATIONS : "acted on"
    SAVED_SEARCHES ||--o{ NOTIFICATIONS : "digest for"
    SEARCH_RUNS |o--o{ NOTIFICATIONS : "built from"
    NOTIFICATIONS ||--o{ NOTIFICATION_JOBS : includes
    JOBS ||--o{ NOTIFICATION_JOBS : "included in"
    NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : "sent via"
```

Applications have no link to searches or runs (ADR-007). Columns and versions are in `04`.

## 7. On-demand matching

```mermaid
sequenceDiagram
    actor User
    participant API as Next.js API
    participant DB as PostgreSQL
    participant Q as SQS search-run-requests (V3)
    participant M as Matching Lambda (V3)
    User->>API: Run now / create / edit criteria (Idempotency-Key)
    API->>DB: Txn: change + pending SearchRun (unique key)
    alt V2
        API->>API: executeSearchRun in-process (12 s)
        API-->>User: 201 with results
    else V3
        API->>Q: { searchRunId }
        API-->>User: 202 pending (dispatchStatus sent or pending)
        Q->>M: deliver (at least once)
        M->>DB: executeSearchRun (claim, score, commit or supersede)
        User->>API: Poll run status
    end
```

## 8. Profile and SavedSearch modifications

```mermaid
flowchart TD
    E[User edit] --> K{What changed?}
    K -->|Name or alerts| N[Update row; no version change; no run]
    K -->|Criteria hash| C[Txn: update criteria, criteria_version + 1, pending run criteria_changed]
    K -->|Pause or archive| P[Status change; in-flight runs end superseded; no digests]
    K -->|Resume| R[Status active + on_demand run]
    K -->|Profile career fields| PR[Profile version + 1]
    PR --> V2{Version}
    V2 -->|V2| NoRun[No rerun: rules ignore Profile]
    V2 -->|V3| Fan[One profile_changed run per active search]
    C & R & Fan --> X[Executed per section 7]
    X --> H[History kept; Applications untouched]
```

## 9. Failure and retry handling (V3)

```mermaid
flowchart LR
    T[Workflow task] -->|transient error| RT[Retry with backoff + jitter]
    RT -->|exhausted| CT[Catch: record failure, continue stage]
    T -->|success| OK[Next state]
    MSG[SQS message] --> W[Lambda consumer]
    W -->|failure| RD[Redelivered]
    RD -->|5 receives| DLQ[DLQ + alarm]
    DLQ -->|runbook replay| MSG
    W -->|stale, paused, duplicate| TERM[Terminal outcome: superseded or suppressed]
    REC[ReconcileNotifications] -->|eligible run without notification| NQ[notifications queue]
```

## 10. Notification delivery (V3)

```mermaid
sequenceDiagram
    participant Q as SQS notifications
    participant N as Notification Lambda
    participant DB as PostgreSQL
    participant R as Resend
    Q->>N: { searchRunId }
    N->>DB: Load run, search, user preferences
    alt Not eligible (paused, not latest, digests off, unverified, past date)
        N->>DB: Mark suppressed (if a row exists)
    else Eligible
        N->>DB: New jobs = matches − closed − dismissed/applied − already notified
        alt No new jobs
            N-->>Q: Done, nothing sent
        else New jobs
            N->>DB: Txn: notification (unique search + date), notification_jobs, delivery pending
            N->>R: Send (Idempotency-Key = delivery id)
            R-->>N: Accepted
            N->>DB: Delivery sent + provider message id
        end
    end
```
