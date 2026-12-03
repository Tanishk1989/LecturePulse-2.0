# LecturePulse

React/Vite frontend, Express API, PostgreSQL/Prisma persistence, Firebase token
verification, private Supabase storage, Groq AI and Supadata captions.

## Setup

Use Node 22. In `BackEnd`, copy `.env.example` to ignored `.env`, configure your
own database/provider credentials, run `npm ci --include=dev` and `npm run build`.
For a NEW local database only: `npx prisma db push`. Never use db push to reconcile
production. Local PostgreSQL must have Supabase-compatible roles `anon` and
`authenticated` for the additive migrations. Run `npm run migrate:deploy`, then
`npm run dev`. In `FrontEnd/Screen 1`, run `npm ci` and `npm run dev`.
The API defaults to port 5000; configure `VITE_BACKEND_URL` if necessary.
Never commit secrets. Firebase verification requires a project ID, not an admin key.

## Reliability contract

- API ownership comes from verified identity, never a body user ID.
- Private media uses time-limited signed links.
- `processing_jobs` persists claims with leases and bounded retries.
- Processing writes lock lease ownership in the SAME transaction as the mutation.
- RAG, speaker labels and concepts use source-hash `processing_stages` checkpoints.
  A crash retries unfinished stages; completed transcripts remain readable.
- Network/AI calls stay outside transactions. Stage side effects are idempotent;
  a crash between side effect and checkpoint may repeat work (not exactly once).
- `/api/live` reports the process. `/api/health` checks startup readiness AND a
  bounded live DB probe, but does not guarantee AI provider quota.
- Collection responses have at most 100 rows, with stable ID cursors. Existing
  clients assemble pages; large-library UI virtualization is still future work.

## Verification and deployment

Backend: `npm run build && npm test`. Unit tests do not inherit production DB
credentials. For integration tests, set `TEST_DATABASE_URL` to a disposable DB
and `RUN_PERSISTENCE_DB_TEST=true`. Frontend: `npm run build`,
`node --test scripts/test-*.mjs`, `npm run test:e2e`.
`npm run lint` still reports legacy debt; do not claim it is a clean gate.

CI provisions disposable PostgreSQL and runs build, tests, and dependency audits.
Enable required `backend`/`frontend` checks in GitHub branch protection and configure
hosting to wait for CI. A workflow alone does not block independent auto-deploys.

Deploy: build -> `npm run migrate:deploy` -> rollout -> health -> authenticated smoke
test. `render.yaml` includes migration in the build command; dashboard-managed
services must use that updated command. Migrations are additive, serialized,
checksum-tracked and transactional. Duplicate records cause failure, not deletion.
Back up before schema changes. Never edit an applied migration.

## Separate worker

Compatibility mode runs workers with the API. For separation, provision an
always-on worker with the same authorized secrets, start `npm run start:worker`,
verify processing, THEN set `PROCESS_ROLE=api` on the web service. Do not switch
before the worker exists. Provisioning/payment requires operator action.

See [operations](docs/OPERATIONS.md) for acceptance, rollback, monitoring and
remaining manual configuration.
