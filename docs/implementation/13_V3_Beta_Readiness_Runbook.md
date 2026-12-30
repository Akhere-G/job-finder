# 13 — V3 beta readiness runbook (T17.3)

**Status:** Written 24 December 2026 with the email digest work (T16.2–T17.2). **None of these checks has been run yet.** Nothing in this runbook has been applied to AWS. Record each result in issue #190 with the date, the environment and the evidence (execution name, log query, message IDs).

The V3 release question: do daily matches arrive reliably, without duplicates, and feel relevant? The roadmap's done-when condition for V3 is the checklist at the end.

## 1. Before the first staging run

1. **Bootstrap root.** Apply `infrastructure/terraform/bootstrap` by hand first (it adds `LogDeliveryForStateMachines`), then the main root.
2. **Parameters.** Create these SecureString parameters (KMS default key) before the main apply. A missing name makes the Lambda fail at start.
   - `/buzzscout/staging/workflow/DATABASE_URL`, used by every workflow task, now including `reconcile-notifications`.
   - `/buzzscout/staging/notification/DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `UNSUBSCRIBE_SECRET` (at least 32 characters) and `APP_URL` (the public `https` origin, the same value as `BETTER_AUTH_URL`).
   - `/buzzscout/staging/retention/DATABASE_URL`.
3. **Web app secret.** Add `UNSUBSCRIBE_SECRET` to the Cloud Run service with **the same value** as the notification worker's parameter. The web app now refuses to start without it, so set it before deploying this release, or every revision fails at start. Unsubscribe links signed with one value can't be read with another.
4. **Resend.** Verify the sending domain for `EMAIL_FROM`. Use a test inbox you control, or `delivered@resend.dev`.
5. **Concurrency quota.** The workers' reserved concurrency now adds up to 10 (ingestion 1, embedding 1, matching 5, notification 2, retention 1), plus the workflow tasks when `reserve_worker_concurrency` is true. Raise the account's Lambda concurrency quota first, or leave reservations off.
6. **Test account.** Sign up on staging with the test inbox, verify the email, turn on **Email digests** in Settings and create one active search with **Email alerts** on.

## 2. Full run from the schedule to an email

1. Either wait for the 05:00 London schedule or start an execution by hand with a new name (the daily name `daily-YYYY-MM-DD` can't be reused for 90 days):
   `aws stepfunctions start-execution --state-machine-arn <arn> --name manual-<date>-1 --input '{"scheduledTime":"<now ISO>"}'`
2. Expect: the execution succeeds. `run-scheduled-search` logs `digest_request_publish_failed` zero times. The notification worker logs `digest_processed` with `status: "sent"`. One email arrives in the test inbox. Its `List-Unsubscribe` header and footer link open `/unsubscribed`.
3. In the database: one `notifications` row for the search and London date, its `notification_jobs`, and one `notification_deliveries` row with `status = 'sent'`, `attempts = 1` and a `provider_message_id`.
4. Run the execution again by hand with another name. Expect no second email: the digest exists for that date, so the worker answers `already_sent`.

## 3. Forced publish failure (T16.4 acceptance)

1. Temporarily remove `sqs:SendMessage` from the `run-scheduled-search` role in the console. Don't change Terraform for this.
2. Make the test search eligible again: delete that day's `notifications` row, or use a new day.
3. Start an execution. Expect `digest_request_publish_failed` (error class only) for the search. The run still completes, and `ReconcileNotifications` logs `notifications_reconciled` with `republished: 1`. Exactly one email arrives.
4. Restore the permission with `terraform apply` and confirm the plan shows no other drift.

**Design note.** The ticket asked for the publish to happen inside each Map item. Publishing is done by the `run-scheduled-search` Lambda instead. A Choice and an SQS task per item adds about 7 history events per search, about 21,000 at 3,000 searches. That breaks the 25,000-event budget the definition tests enforce. The Lambda publishes after the run completes and never fails the item over a publish error. Reconcile covers a lost publish.

## 4. 100 duplicate messages

1. Pick a `searchRunId` that is eligible and has no digest yet.
2. Send the same body 100 times:
   `for i in $(seq 1 10); do aws sqs send-message-batch --queue-url <notifications-url> --entries "$(for j in $(seq 1 10); do printf '{"Id":"m%s","MessageBody":"{\\"schemaVersion\\":1,\\"searchRunId\\":\\"<id>\\"}"},' $j; done | sed 's/,$//; s/^/[/; s/$/]/')"; done`
3. Expect: one `notifications` row, one delivery `sent` with `attempts = 1`, one email. The other 99 `digest_processed` lines say `already_sent`, and nothing reaches the DLQ.
4. **Resend idempotency.** The `Idempotency-Key` is `digest/<deliveryId>`, and the message body is the same on every retry. Resend keeps keys for 24 hours and answers a concurrent reuse with 409. Confirm in the Resend dashboard that only one email was accepted.

## 5. Dead-letter replay

1. Send one malformed message (`{"schemaVersion":1,"searchRunId":"not-a-uuid"}`), and one valid message while the worker's `RESEND_API_KEY` parameter holds an invalid value. The worker caches its runtime per container, so wait for new containers or update the function's configuration.
2. After 5 receives both reach `buzzscout-staging-notifications-dlq`. The `dlq-buzzscout-staging-notifications-dlq` alarm fires, and the delivery row shows `failed` with `last_error_code = http_401`.
3. Restore the key, then replay: `aws sqs start-message-move-task --source-arn <dlq-arn>`.
4. Expect: the valid message is delivered once (`attempts` goes up, `status = 'sent'`). The malformed one returns to the DLQ. Purge it after recording it.

## 6. Retention

1. Invoke `buzzscout-staging-retention` once by hand. Expect `retention_applied` with the three counts and no `retention_failed`.
2. Spot-check that each search's latest completed run is still there.

## 7. Cost forecast

Record the 30-day forecast from AWS Cost Explorer, Google Cloud billing, Neon, Upstash and Resend, with the total in GBP against the £10–£20 target. Watch the Bedrock Titan usage (embedding batches) and the Step Functions state transitions (about 23,400 history events a day at the beta ceiling).

## 8. Ranking evaluation

Run `npm run eval:ranking` against staging data and record the results from T12.7 in the issue.

## 9. Done-when checklist (roadmap V3)

- [ ] Every active search gets one daily run (section 2, `daily_run_summary` counts).
- [ ] Results stay fresh without user-triggered provider calls (scheduled runs use `refreshBoards: false`; check that the ingestion stage refreshed the boards).
- [ ] Each search sends at most one digest a day with only new jobs (sections 2 and 4).
- [ ] Nothing is duplicated under retry tests (sections 3 and 4).
- [ ] A DLQ replay has been rehearsed (section 5).
