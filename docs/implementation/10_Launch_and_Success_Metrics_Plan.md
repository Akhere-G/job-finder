# 10 — Launch & Success Metrics Plan

**Status:** Canonical · Each version (V1, V2, V3) ends with a private beta of 5–10 UK tech job seekers (D36). Metrics are hypotheses to validate. See the [roadmap](06_Implementation_Roadmap.md).

## Product thesis and measurement

People who dislike scanning job boards will value a short list of UK tech vacancies that fit their preferences, with clear reasons, honest freshness and fewer repeats. Recruit testers across seniority, locations, work-mode needs and salary expectations. Use structured logs, database counts and consented interviews, with no analytics SDK or tracking cookies. Keep research notes separate from account data.

Measure useful matches per active searcher per week through saved roles and explicit feedback. Follow the journey from guest search to first useful result, optional sign-up, creation of independent SavedSearches, recommendations, first digest and application tracking. Compare structured and hybrid rankings against labelled UK vacancies before and during beta.

| Question                                             | Exercise                                                                                      | Initial evidence target                                                                            |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| V1: Do first-time users find useful jobs?            | Search and judge the shortlist, save one role                                                 | ≥70% complete a search, ≥50% mark one useful result, no P0/P1 issues                               |
| V2: Does ongoing search repay the onboarding effort? | Onboard, import browser saves, create independent searches, edit one and track an application | ≥60% complete onboarding, ≥3 testers return within seven days                                      |
| V3: Are daily recommendations worthwhile?            | Observe one week of scheduled runs and optional digests                                       | No duplicate digest, at least half of opted-in testers call results relevant                       |
| V3: Does hybrid retrieval improve fit?               | Label top results and compare against a rules baseline                                        | Improvement in precision@10 or nDCG@10 within latency/cost targets; investigate cohort regressions |
| V4: Can users control their data and alerts?         | Pause and archive, opt out, request data and delete account                                   | No critical security/privacy findings, high-risk flows verified                                    |

Five to ten testers support qualitative decisions. Record comments and examples alongside percentages.

## Engineering dashboard

| Metric                                               | Starting target or action                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Successful guest catalogue queries                   | ≥95% end with results or an explained empty/degraded state                                 |
| Guest p95 query latency                              | <1.5 seconds with representative beta inventory                                            |
| Boards successfully refreshed by the daily execution | ≥95% target, investigate drops below 80%                                                   |
| Daily completion                                     | ≥99% of runs terminal within 2 hours during beta                                           |
| Failed provider, backlog or fallback counts          | Track by provider and stage, alert on major outage or sustained degradation                |
| On-demand dispatch and completion                    | Track pending age, p95 completion, failure and supersession rates                          |
| Notification delivery                                | Track accepted, delivered where known, skipped, uncertain, retries and detected duplicates |
| Queue and DLQ                                        | Alert on DLQ messages or growing queue/pending age                                         |
| Monthly spend                                        | Forecast against £10–£20 including AWS, Cloud Run, Neon, email, embeddings and domain      |

## Beta operations and release gates

1. Keep the employer coverage and digest behaviour clear in invitations. Obtain consent for research notes separately.
2. Verify CI, deployment/recovery, privacy notice, provider usage, deletion, IAM, cost alarms and accessibility gates before opening access. Rehearse DLQ replay and suppress notifications during drills.
3. Collect relevance ratings, missing employers, unclear salary/location, and the most frustrating steps. Fix issues by severity, then review retention, cost, ranking and support capacity with the decision register.
4. Use the product claim “Your job scout checks selected UK employers and shows the roles worth your time.” Keep marketing approval, paid acquisition and any public launch decision outside this beta plan.
