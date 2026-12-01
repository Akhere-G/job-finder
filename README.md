# BuzzScout

BuzzScout is a planned UK tech job discovery and application-tracking app. The V1 private beta will ingest a curated employer catalogue once per day, run independent SavedSearches against that shared catalogue, and send opt-in digests of new recommendations.

## Current Progress

The Next.js starter, sample Vitest and Playwright tests, Playwright CI, Dockerfile and Compose scaffolding are present. The database schema, ATS adapters, account features, matching and AWS pipeline are planned.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Other existing commands are `npm run lint`, `npm run build`, `npm test -- --run` and `npm run test:e2e` after installing Playwright's browsers. See the roadmap for pending database and container setup.

## Architecture and roadmap

The approved design uses Next.js, TypeScript, Drizzle and PostgreSQL with pgvector. EventBridge Scheduler triggers a Step Functions Standard workflow at 05:00 Europe/London to ingest Greenhouse, Lever and Ashby boards, batch current embeddings and match active SavedSearches. SQS supports on-demand matching and digest delivery. SearchRun results and application activity have separate histories.

The detailed specs and agent instructions are currently Git-ignored by repository policy. The following paths are available in a workspace that contains the local documentation.

- [Decision register and documentation index](docs/implementation/README.md)
- [Technical design and product scope](docs/implementation/01_Technical_Design_Document.md)
- [Implementation roadmap](docs/implementation/06_Implementation_Roadmap.md)
- [Architecture decisions](docs/implementation/adr/README.md)
- [Engineering instructions](CLAUDE.md)
