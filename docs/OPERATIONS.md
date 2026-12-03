# Operations runbook

## Acceptance

- Both builds and tests pass; real PostgreSQL tests run in CI, not skipped.
- Migration can run twice without deleting records or reapplying changed SQL.
- Health returns 503 on DB failure and 200 after recovery.
- Expired/replaced claims cannot commit processing writes.
- Failed stages retry, completed stages skip, changed source invalidates them.
- Authenticated upload/import -> transcript -> notes succeeds.
- Provider throttling preserves completed content with bounded retry.
- Pagination never silently truncates a library or turns errors into empty data.

## Incident recovery

Compare `/api/live`, `/api/health`, `/api/health/db`. Inspect safe log codes, not raw
connection strings. For bad credentials, the operator updates the secret and
redeploys; do not repeatedly guess passwords. For schema failure, run the deployment
migration from an authorized environment. Stop on duplicates: review/export them
before remediation. Do not delete completed content to clear a failed job.

Inspect queue state, attempts, available_at, lease_until and stage states. Future
available_at may be legitimate cooldown. Never reset an active lease. Expired
claims recover automatically; failed jobs require a user retry. Provider execution
is not exactly-once billing.

## Rollback and monitoring

Roll back application code through hosting; leave additive schema in place. Check
old-version compatibility. Never run destructive down migrations during an outage.
Agree on recovery point/data-loss implications before restoring a backup.

Configure external health/latency checks, queue-age/failure alerts and provider error
rates. Assign an alert owner. Keep transcripts, credentials and provider bodies out
of logs. Local code does not create an on-call service or guarantee backups.

## Operator configuration

- GitHub branch protection and hosting CI gating.
- Dedicated worker provisioning before API-only mode (possibly paid).
- Monitoring destination, alert owner, backup retention and a real restore drill.
- Google login/browser permissions and live provider smoke tests when account access
  or quota is unavailable to the developer.

## Remaining engineering debt

- Existing frontend lint errors must be repaired before lint is a required gate.
- The UI still assembles full libraries from bounded pages; add virtualization or
  on-demand rendering before supporting very large accounts.
- Fixture browser tests do not prove live Firebase/storage/AI availability.
- Measure load and AI quality before claiming enterprise scale or accuracy.
