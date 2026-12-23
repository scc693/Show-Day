# Show Day v0.4.0 staging and release

The versioned deployment.json is a project manifest for the Workers API. It is not a CLI configuration. The production site must stay on its current release until staging checks pass and a release is authorized.

## Environment inventory

| Environment | Intended Worker | D1 database | Entry point |
| --- | --- | --- | --- |
| Staging | showday-staging | showday-staging | server/worker.js |
| Production | showday | showday-production | server/worker.js |

Both databases received migrations/0001_fair.sql at baseline initialization. They are separate, single-fair datasets. Do not point a staging Worker at production. Binding IDs in deployment.json are resource identifiers. Credentials, Access secrets and volunteer identities belong outside the repository.

## Prepare staging

1. Run the test commands in README.md. Use the matching Worker, assets directory, compatibility date and bindings from deployment.json. Before changes, record the prior Worker version, export a private backup and verify it in isolation. Verify the actual staging DB ID against deployment.json. Apply missing SQL files once in numerical order on an isolated copy first. Fresh databases start with 0001_fair.sql. Verify applied migrations before adding any missing files through 0005_receipts.sql. Never reapply 0002–0005. Inspect IDs, row counts, legacy results, numbered seats, decision versions and booth uniqueness. Stop legacy writers during cutover.
2. Configure a dedicated Cloudflare Access application on the staging hostname, including /api/*, with a restrictive allowlist. Keep alternate and preview URLs disabled or protected. Obtain that application's audience and the account team issuer. Use separate Access audiences for staging and production.
3. Set ACCESS_ISSUER to the HTTPS team origin ending in .cloudflareaccess.com with no trailing slash, ACCESS_AUD to the application audience, and ROLES_JSON to a secret JSON object mapping lowercase authorized email addresses to admin, desk or judge. The API denies missing configuration, unsigned requests, unknown identities, expired tokens and audience mismatches. Do not assign roles from a request body.
4. Package server/worker.js as the main ES module with server/db.js, public/operations.js, public/fair.js, public/rules.js and public/catalog.js as additional JavaScript modules, preserving relative paths. Upload public/ as static assets. Include the assets completion JWT and both ASSETS and DB bindings in Worker version metadata. Keep /api/desk and /api/receipt on the Worker and use no static SPA fallback. Set the RELEASE text binding to the Git commit SHA. GET /healthz must return HTTP 200 with that release and ok set to true. Retain all three runtime settings during uploads.
5. Open /api/login through Access to sign in and continue to /?shared=1. The banner must show Shared, the intended role and a revision. Plain / opens the same interface with browser-local storage. Never treat a successful local test as a shared test.

## Role checks

| Role | Permissions |
| --- | --- |
| desk | Match and correct exhibitors, check in, mark status, print and filter records |
| judge | Recorder account with active, trained staff link by verified Access subject. Claim eligible work and record only accepted assigned tags. Judge profiles alone grant no access. |
| admin | Secretary, staff and schedule administration, locations, vendors, review, release, reopening and backups |

This local candidate requires protocol 5 for all writes. Update the assets and Worker together with the proposed schema after separate authorization. Keep protocol 4 and older writers offline. Each new intent requires a same-origin JSON POST and the current revision. A single D1 batch commits the revision, changes, audit and any protected receipt. See [receipt scope and recovery](docs/readiness-progress.md). Reload scoped data after conflict. Never retry an unknown outcome automatically. Use a new dedicated database plus `ISOLATED_RESTORE=yes` only on the isolated recovery Worker. Leave the binding unset on live systems. Only an isolated shared admin sees the restore controls. The API independently enforces the binding. Shared restore remains limited to 6 MiB. Full JSON up to 12 MiB is supported for local browser recovery only. Treat larger-than-shared archives as a release blocker until isolated hosted recovery is proven. Validate restore limits including the 8 MiB request envelope, batch sizes, SQLite JSON operators and generated columns on real D1.

## Staging gate

Run the A–G checks in [the ledger](docs/v0.4-progress.md) through Access with synthetic accounts on an iPhone and office laptop. Verify assets and SHA, failed login, paused access, privacy of recorder JSON, competing claims, lost responses, stale updates, printouts and restore reconciliation. Never run the loopback smoke harness against hosted data. Record timing, revisions, archive bytes and any discrepancies. Health alone is insufficient.

## Deployment identity

Confirm the active deployment and each version receiving traffic before copying settings. The last uploaded version can differ from the deployed version. Check the active version’s release label, compatibility date, optional staging-only tester binding, role configuration, asset routing and D1 target. Preserve both Access audiences separately. Reserve `/api/*` and `/healthz` for Worker handling. Verify the returned release through Access and record its Git tree and static asset set. Do not promote a release label that cannot be traced to a reviewed commit. Check logs and traces for availability before rehearsals. Keep sensitive fields and tokens out of logs.

## Promotion and recovery

Require separate approval after staging acceptance. Record the previous Worker version, tested SHA, production bindings and a verified private backup. Confirm release, schema, sign-in and role permissions after promotion. The v0.3 Worker can bypass review and cannot safely write this schema. Keep it offline. Use a compatible forward fix or recover into an isolated replacement and revalidate access before switching. Never drop tables or overwrite the live dataset during rollback.
