# Show Day release runbook

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Read [AGENTS.md](AGENTS.md) and [the development workflow](docs/DEVELOPMENT.md). The versioned `deployment.json` describes the Workers API bundle. Run the release tool with Node 24 from a clean Git checkout. Do not deploy with a hand-built manifest.

| Lane | Worker and custom domain | D1 | Trigger |
| --- | --- | --- | --- |
| Canary-Build | [showday-staging](https://showday-staging.clearteck.org/api/login) | showday-staging | Cloudflare Workers Builds on this branch only |
| main | [showday](https://showday.clearteck.org/) | showday-production | Owner-approved manual release only |
| Other branches and pull requests | None | Disposable SQLite fixtures | Tests only |

## Preflight

- Inspect the active deployment and record the version receiving 100% of traffic, current release, DB ID, migration level, Access gate and prior compatible rollback target. Stop on split traffic. The latest upload can be inactive.
- Keep a verified private recovery point and rehearse restoration before changing data or schema. For a promotion, capture a fresh private backup, verify it independently and suspend incompatible writers. Never upload backups into the repository.
- Check the actual database against the migration inventory. Staging uses 0001 through 0005 and protocol 5. Production remains on the legacy line until a separate cutover. The release script checks the Git migrations tree against the pinned target. That check cannot inspect live SQL. Do not repin just to bypass a mismatch.
- Keep the entire staging host behind Access. Production protects `/api/*`. Verify the custom host, audience and team issuer independently. Disable workers.dev and preview routes. Maintain role mappings outside Git. Staging tester configuration stays on staging. Never enable `ISOLATED_RESTORE` on shared hosts.

## Staging automation

In Workers Builds connect `scc693/Show-Day` to `showday-staging`, include only the exact branch `Canary-Build`, include all paths, use repository root and set `NODE_VERSION=24`. Use a managed build credential. Never put tokens in GitHub source or print environment values.

| Setting | Value |
| --- | --- |
| Build command | `node --test tests/*.test.js` |
| Deploy command | `node tools/release.mjs deploy staging` |
| Read-only local plan | `node tools/release.mjs plan staging` |

1. Merge the reviewed commit. Workers Builds and the GitHub push checks start independently. The deployment command waits for a successful `test.yml` push run on the exact GitHub SHA. An unavailable GitHub API, failed tests, timeout or a moved branch blocks release. Retry the current commit in Workers Builds after correcting the cause.
2. The tool packages tracked blobs from that commit. It calculates a source bundle fingerprint over the modules, source asset manifest, entry point, runtime date and migration tree. It stamps the environment and 12-character SHA into the browser build label, hashes the resulting asset manifest and writes `/release.json` last. The marker excludes itself from the manifest digest.
3. The release binding is the full 40-character SHA. The metadata binding and static marker also carry the environment, Git tree, migration tree, asset digest and source bundle fingerprint. All Worker modules are uploaded together with the matching static assets. The tool inherits Access and role settings from the active version by ID, validates D1 and reserves `/api/*` and `/healthz` for the Worker.
4. Before switching traffic, the tool reads the inactive version back, compares every module, validates bindings and routing, and rechecks GitHub and the existing deployment. It verifies the resulting active version. A failed final health check can occur after traffic moved. Inspect the active deployment before retrying.
5. A signed-out redirect to Cloudflare Access only verifies the gate. Sign in with an approved test account. Compare [staging health](https://showday-staging.clearteck.org/healthz), [the static marker](https://showday-staging.clearteck.org/release.json) and the GitHub commit. Health must return 200, `ok=true` and matching identity fields. It checks D1 and reads the marker through the Worker asset binding. Verify the browser build label after a fresh load, then the Shared role and revision. Local practice is separate.

## Production gate

There is no automatic production deployment. Keep production credentials outside Workers Builds and source control. Before approval, verify the exact main push run, the active accepted staging SHA, matching source bundle, database readiness, role tests, backup, rollback and device sign-off. Record the owner's approval of the full main SHA. Review the plan from that clean checkout. In an authorized operator session with Cloudflare account ID and API token supplied securely, use the following commands only after those checks.

```sh
node tools/release.mjs plan production
node tools/release.mjs deploy production --approve-production "$APPROVED_MAIN_SHA" "$ACCEPTED_STAGING_SHA"
```

The approval arguments pin the two commits. The owner approval itself is a human control. The command rejects Workers Builds execution, differing source bundles, a different staging release and an unreviewed schema change. Current release lines differ. Plan and authorize the migration separately before promoting Canary. Never run legacy writes against upgraded D1.

## Verification and recovery

- Record environment, tested SHA and tree, CI URL, build ID, active and previous Worker versions, deployment ID, D1 name, revision, marker digests, signed-in health, role checks and open items. Verify alternate URLs remain disabled. Check production health, public practice and protected shared mode separately after an authorized release.
- If a release fails before activation, confirm the previous version is still serving. Preserve the failure evidence. If identity or permissions fail after activation, stop shared testing. Use an approved rollback to a verified compatible version or ship a reviewed forward fix. Repeat the checks. Rollback of a Worker does not rewind D1. Never overwrite or drop the live database.
- Keep the private archive and any recovery credentials outside the incident report. Rehearse data recovery on a new isolated target and independently reconcile totals and permissions before authorizing a traffic change.

## Canary acceptance

| Role | Permissions |
| --- | --- |
| desk | Match and correct exhibitors, check in, mark status, print and filter records |
| judge | Recorder account with active, trained staff link by verified Access subject. Claim eligible work and record only accepted assigned tags. Judge profiles alone grant no access. |
| admin | Secretary, staff and schedule administration, locations, vendors, review, release, reopening and backups |

This release line requires protocol 5 for all writes. Keep protocol 4 and older writers offline. Each new intent requires a same-origin JSON POST and the current revision. A single D1 batch commits the revision, changes, audit and any protected receipt. See [receipt scope and recovery](docs/readiness-progress.md). Reload scoped data after conflict. Never retry an unknown outcome automatically. Use a new dedicated database plus `ISOLATED_RESTORE=yes` only on the isolated recovery Worker. Leave the binding unset on live systems. Only an isolated shared admin sees the restore controls. The API independently enforces the binding. Shared restore remains limited to 6 MiB. Full JSON up to 12 MiB is supported for local browser recovery only. Treat larger-than-shared archives as a release blocker until isolated hosted recovery is proven. Validate restore limits including the 8 MiB request envelope, batch sizes, SQLite JSON operators and generated columns on real D1.

## Staging gate

Run the A–G checks in [the ledger](docs/v0.4-progress.md) through Access with synthetic accounts on an iPhone and office laptop. Verify assets and SHA, failed login, paused access, privacy of recorder JSON, competing claims, lost responses, stale updates, printouts and restore reconciliation. Never run the loopback smoke harness against hosted data. Record timing, revisions, archive bytes and any discrepancies. Health alone is insufficient.
