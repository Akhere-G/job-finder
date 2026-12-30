# BuzzScout

BuzzScout is a planned UK tech job discovery and application-tracking app. The V1 private beta will ingest a curated employer catalogue once per day, run independent SavedSearches against that shared catalogue, and send opt-in digests of new recommendations.

## Current Progress

The Next.js starter, sample Vitest and Playwright tests, Playwright CI, Dockerfile and Compose scaffolding are present. The database schema, ATS adapters, account features, matching and AWS pipeline are planned.

```bash
npm ci
npm run dev
```

Git hooks check secrets, lint, formatting and commit messages on every commit. Set them up once per clone:

```bash
brew install gitleaks && npm ci
```

Open [localhost:3000](http://localhost:3000). Other existing commands are `npm run lint`, `npm run build`, `npm test -- --run` and `npm run test:e2e` after installing Playwright's browsers. See the roadmap for pending database and container setup.

## Employer catalogue

Edit [the seed file](lib/employers/seed-data.json) to add a Greenhouse, Lever or Ashby board. Run `npm run db:seed:validate` to check each enabled board against its public feed and report the number of open and UK-relevant postings. If a board has zero UK-relevant postings, record evidence of the employer's UK hiring presence before including it.

Run `npm run db:seed` and `npm run db:refresh` to apply the catalogue and populate jobs in the database selected by `DATABASE_URL`. Mark a confirmed obsolete board with `"disabledReason": "retired"`. Seeding then disables the existing board and closes its open jobs while preserving its history.

## Cloud Run releases

BuzzScout runs on Cloud Run in `europe-west1` with PostgreSQL 17 on Neon in `aws-eu-west-2`. The Cloud Run service starts at zero instances and requires Cloud Run Invoker access during hosting verification. Monthly Google Cloud alerts at £10 and £15 cover the BuzzScout project. Neon and Upstash usage is tracked in their own consoles.

A successful CI run for the current `main` commit triggers [Deploy](.github/workflows/deploy.yml). The workflow uses Workload Identity Federation to publish a Node 24 standalone image to Artifact Registry and deploy it by digest. It gives the candidate a temporary tag at 0% of service traffic. A signed Chromium smoke test checks the landing page, the partial prefetch of the search page and a database-backed search. A failed check leaves traffic on the current revision. After promotion, the workflow removes the temporary tag.

The workflow uses the repository variables `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_RELEASE_SERVICE_ACCOUNT`. The federation provider restricts access to the deployment workflow on this repository's `main` branch. The release identity can publish images and deploy and invoke the service. The separate Cloud Run runtime identity reads the Secret Manager versions referenced by `DATABASE_URL`, `RATE_LIMIT_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_SECRET` and `RESEND_API_KEY`.

The service uses the rightmost address supplied by Cloud Run for search rate limiting. Reverify the trusted hop when the ingress path changes. The project's Cloud Logging sink excludes Cloud Run request logs because they contain client IPs and URLs with search criteria. Application logs still go to Cloud Logging.

Use the pooled Neon connection for the app. Before deploying a schema change, apply the committed migrations with `npm run db:migrate` using a direct Neon connection and a migration role. Keep changes compatible with the revision that currently serves traffic so it remains a rollback target. Apply any new read grants needed by the runtime role as part of the migration procedure.

### Verify or roll back a release

The smoke script accepts the service URL or a revision's tag URL. For an authenticated service, use a Cloud Run identity token for the service audience, including when testing a tagged revision. An authenticated project owner can run the check locally with the Google Cloud CLI.

```bash
npx playwright install chromium
SMOKE_ID_TOKEN="$(gcloud auth print-identity-token)" \
  node scripts/smoke-deploy.mjs "$SERVICE_URL"
```

Choose the last known-good revision from the Cloud Run Revisions tab, or list revisions and check the current allocation with the CLI. Set `PROJECT_ID` and `PREVIOUS_REVISION` before running the traffic update. Run the smoke script again against the service URL after the traffic change.

```bash
gcloud run revisions list --service=buzzscout --project="$PROJECT_ID" --region=europe-west1
gcloud run services describe buzzscout --project="$PROJECT_ID" --region=europe-west1 \
  --format='yaml(status.traffic)'
gcloud run services update-traffic buzzscout --project="$PROJECT_ID" --region=europe-west1 \
  --to-revisions="$PREVIOUS_REVISION=100"
```

## Architecture and roadmap

The approved design uses Next.js, TypeScript, Drizzle and PostgreSQL with pgvector. EventBridge Scheduler triggers a Step Functions Standard workflow at 05:00 Europe/London to ingest Greenhouse, Lever and Ashby boards, batch current embeddings and match active SavedSearches. SQS supports on-demand matching and digest delivery. SearchRun results and application activity have separate histories.

The detailed specs and agent instructions are currently Git-ignored by repository policy. The following paths are available in a workspace that contains the local documentation.

- [Decision register and documentation index](docs/implementation/README.md)
- [Technical design and product scope](docs/implementation/01_Technical_Design_Document.md)
- [Implementation roadmap](docs/implementation/06_Implementation_Roadmap.md)
- [Architecture decisions](docs/implementation/adr/README.md)
- [Engineering instructions](CLAUDE.md)
