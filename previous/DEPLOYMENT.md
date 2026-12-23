# Staging and release

The versioned deployment.json is a project manifest for the Workers API. It is not a CLI configuration. The production site must stay on its current release until staging checks pass and a release is authorized.

## Environment inventory

| Environment | Intended Worker | D1 database | Entry point |
| --- | --- | --- | --- |
| Staging | showday-staging | showday-staging | server/worker.js |
| Production | showday | showday-production | server/worker.js |

Both databases received migrations/0001_fair.sql at baseline initialization. They are separate, single-fair datasets. Do not point a staging Worker at production. Binding IDs in deployment.json are resource identifiers. Credentials, Access secrets and volunteer identities belong outside the repository.

## Prepare staging

1. Run the test commands in README.md. Use the matching Worker, assets directory, compatibility date and bindings from deployment.json. For a fresh D1 database run the migration once and verify the exhibitors, entries and events tables plus the adult_placing index.
2. Configure a dedicated Cloudflare Access application on the staging hostname, including /api/*, with a restrictive allowlist. Keep alternate and preview URLs disabled or protected. Obtain that application's audience and the account team issuer. Use separate Access audiences for staging and production.
3. Set ACCESS_ISSUER to the HTTPS team origin ending in .cloudflareaccess.com with no trailing slash, ACCESS_AUD to the application audience, and ROLES_JSON to a secret JSON object mapping lowercase authorized email addresses to admin, desk or judge. The API denies missing configuration, unsigned requests, unknown identities, expired tokens and audience mismatches. Do not assign roles from a request body.
4. Package server/worker.js as the main ES module with server/db.js, public/rules.js and public/catalog.js as additional JavaScript modules, preserving relative paths. Upload public/ as static assets. Include the assets completion JWT and both ASSETS and DB bindings in Worker version metadata. Keep /api/desk on the Worker and use no static SPA fallback. Set the RELEASE text binding to the Git commit SHA. GET /healthz must return HTTP 200 with that release and ok set to true. Retain all three runtime settings during uploads.
5. Open /api/login through Access to sign in and continue to /?shared=1. The banner must show Shared, the intended role and a revision. Plain / is local practice even when a D1 binding exists. Never treat a successful local test as a shared test.

## Role checks

| Role | Permissions |
| --- | --- |
| desk | Check in entries, edit linked exhibitor details, make safe corrections, print books and review reports |
| judge | Read anonymized exhibits, record and clear results |
| admin | All operations, including confirming result-clearing corrections and importing into an empty desk |

Use separate signed-in test profiles. Check in two fictional entries, refresh the judge view and record a result. Verify no identity fields in the judge response. Attempt a stale update from a second device, refresh and verify the result survived. Confirm the desk cannot change an awarded class. Rehearse a backup in an empty local profile and compare counts and award totals. Verify the shared data remains unchanged.

A D1 batch writes a unique increasing revision before the entry updates. A conflict rolls back the batch. Events record actor subject, revision, action, time and a limited summary. They do not preserve complete before-images of every field. Data refresh is manual. Confirm that the target account's D1 query limits accommodate the planned restore size.

## Release and rollback

After staging acceptance, record the previous Worker version and take a verified full manual backup. Publish the tested revision using production bindings, its own Access application and role settings. Verify HTTPS at showday.clearteck.org, test both modes and record the Worker version with the Git commit. A rollback restores the previous Worker version only. Never drop tables or overwrite records as part of a Worker rollback. If reverting to the static v0.2 application, keep v0.3 data isolated and avoid opening the same local practice profile with both versions.
