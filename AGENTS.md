# Show Day · Feature · end-user development instructions

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Start from feature and submit scoped work back here. At intake record the affected role, observed difficulty, desired behavior, what is excluded, acceptance examples and who will review. Use local tests. Capture feedback without private details. Promote selected work into a Canary-based topic with a rehearsal and rollback plan. No hosted tests or deployments from feature.

Read [the branch policy](BRANCHES.md) before work. It governs routing and promotion.

Read [the development guide](docs/DEVELOPMENT.md) and [the release runbook](DEPLOYMENT.md) first. These rules apply to every directory and to human and automated contributors.

## Start safely

- Confirm the repository, branch, upstream SHA and working tree. Preserve unrelated edits. Never reset someone else's work, force-push, rewrite a released commit or silently resolve a schema conflict.
- Route experiments to skunkworks, discussed user needs to feature and release rehearsal or defect fixes to Canary-Build. For main PRs verify the snapshot-ready check and the exact backup/current tree. Confirm rotation after merge.
- Reproduce a bug before fixing it. Add a regression test. Keep changes narrow and use synthetic examples with anonymous exhibit text. Never copy private data, backups, credentials, Access assertions or organization settings into Git, test fixtures, screenshots, issues or logs.
- Preserve browser-local practice, authenticated shared mode and the paper fallback. A failed shared operation must never switch to local storage or silently replay. Resolve uncertain writes by receipt or office reconciliation.
- Verify authorization and current assignment server-side on every read, write and receipt lookup. Keep names, addresses and unrelated data out of recorder responses. Preserve leading-zero tags, stable exhibit IDs, immutable decision history, revision conflicts and atomic D1 writes.
- Follow the [operation-specific data flow](docs/DEVELOPMENT.md#preferred-data-flow) for new shared features. Never load the entire fair for a routine lookup or poll. Keep exports private and recovery isolated. New storage providers, migrations, paid resources, Access changes and destructive operations require explicit scope.

## Before merging

1. Run `node --test tests/*.test.js`, the loopback Playwright suite and `git diff --check`. Run `node tools/rehearsal.js` on Canary for data, reporting or recovery work. State what was skipped. Never point the smoke harness at a hosted Worker.
2. Review the diff, new dependencies, migration compatibility, role visibility, conflict behavior, mobile layout and recovery implications. Include exact test results, limitations, rollback and the intended target in the pull request.
3. Confirm the tested head is unchanged and the target is correct. Merge only with authorization. Confirm the merged tree and the green GitHub push run for the resulting commit. A green pull request alone cannot identify a release.

## Deployments

- Merging or pushing to `Canary-Build` starts the staging release path. Treat that as a hosted change. Feature branches and pull requests are test-only. Use a committed, pushed GitHub SHA for live testing. Never upload a local build, assign a guessed SHA or deploy assets separately.
- Use Workers Builds and the repository release tool for staging. Require a clean tree, matching branch head, exact successful push run, pinned schema, active-version bindings and module readback. Verify the active traffic version after deployment. The newest upload may be inactive.
- `main` has no automatic production deployment. A merge, a staging approval and a request to test live do not authorize production. Require the owner's explicit approval for the exact main commit, an accepted staging candidate, a verified private backup, compatible schema and a rollback plan. Never switch databases or apply SQL as part of a routine release.
- Keep staging and production Worker, D1, roles and Access audiences separate. Keep workers.dev and preview URLs off. Never enable isolated recovery on either shared environment. Stop on drift, partial traffic, a failed check or an unexpected binding.
- Report repository SHA, tree, CI link, Worker version, prior version, deployment, environment, release marker, checks and remaining gaps separately. A login redirect proves the gate only. Signed-in health, shared workflows and real-device acceptance need their own evidence.
