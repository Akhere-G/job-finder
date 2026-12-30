# T23/T24 release rollback (T23.18, #319)

Use this if the profile-first release (schema reset, re-seed, daily match) has to be undone. Do the steps in this order and stop once the service is healthy. Steps 3 and 4 also work as switches without a full rollback.

## 1. Restore the database from the Neon snapshot branch

The owner takes the snapshot branch before the reset (for example `pre-t23-reset`).

1. In the Neon console, open the project and go to **Branches**, then to the snapshot branch.
2. Choose **Restore** on the production branch from the snapshot branch, or reset production to it from **Reset from parent / snapshot**. Restoring replaces the production data with the pre-reset state. Neon keeps the replaced state as a backup branch.
3. Check that the restored database is at the old migration: `SELECT id FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1;` should match the last migration of the previous revision.
4. Don't run `npm run db:migrate` or the Deploy workflow until step 2 is done. Otherwise the new migrations run against the restored data again.

## 2. Send Cloud Run traffic back to the previous revision

```sh
gcloud run revisions list --service buzzscout --region europe-west1 --project "$PROJECT"
gcloud run services update-traffic buzzscout --region europe-west1 --project "$PROJECT" \
  --to-revisions "<previous-revision>=100"
```

The previous revision is the one that served 100% of traffic before the release. Check `/` and sign-in on the public URL afterwards. A later push to `main` deploys again, so pause merging until the fix is ready.

## 3. Turn check-ins off

`CHECK_INS_ENABLED` is set on the Cloud Run service, not in the repository:

```sh
gcloud run services update buzzscout --region europe-west1 --project "$PROJECT" \
  --update-env-vars CHECK_INS_ENABLED=false
```

This creates a new revision. When the flag is off, `GET /api/check-ins` returns `[]` and both POST endpoints answer 404. Set it back to `true` the same way.

## 4. Switch job insights to the rules extractor

Set the Terraform variable `job_insights_model` to `rules`. Change its default in `infrastructure/terraform/workers-variables.tf`, or pass `TF_VAR_job_insights_model=rules` in `.github/workflows/terraform.yml`, then merge so the Terraform workflow applies it. This stops the Nova Micro calls in the daily workflow and keeps the `rules` rows.

In an emergency, before that apply, set the variable on the Lambda directly:

```sh
aws lambda update-function-configuration --region eu-west-2 \
  --function-name buzzscout-production-extract-job-insights \
  --environment "Variables={...existing...,JOB_INSIGHTS_MODEL=rules}"
```

`--environment` replaces the whole map, so copy the existing variables from `aws lambda get-function-configuration` first. The next Terraform apply restores whatever the variable says.
