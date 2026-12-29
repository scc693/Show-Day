# Show Day branch policy

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.
>
> Develop and test in **Codex Cloud** by default. Use **Codex Desktop** only when a task explicitly requires it. Record why Desktop is needed.

| Branch | Responsibility | Next step |
| --- | --- | --- |
| [2.0-Skunkworks](https://github.com/scc693/Show-Day/tree/2.0-Skunkworks) | Isolated Show-Day 2.0 development and owner-only testing. | Hold for Stuart’s manual release authorization. |
| [skunkworks](https://github.com/scc693/Show-Day/tree/skunkworks) | Speculative experiments. Run only on loopback with disposable data. | Extract a promising idea into a small proposal. |
| [feature](https://github.com/scc693/Show-Day/tree/feature) | Build a scoped response to a discussion with fair staff or volunteers. | Submit the reviewed change set for rehearsal. |
| [Canary-Build](https://github.com/scc693/Show-Day/tree/Canary-Build) | Stress testing, bug fixes and acceptance against isolated staging. | Approve a specific tested release for a main PR. |
| [main](https://github.com/scc693/Show-Day/tree/main) | Launch candidates and approved production releases. | Separate production approval and manual deployment. |
| [backup](https://github.com/scc693/Show-Day/tree/backup) | Exact previous and current main source snapshots. | Recover into a review branch. Never deploy the branch. |
| [archive](https://github.com/scc693/Show-Day/tree/archive) | Curated historical milestones. | Study or port a specific change with new tests. |

## Moving work

Use short-lived topic branches named work/<issue>, lab/<idea>, fix/<issue> or promote/<release> from the intended target. Keep unrelated changes separate. Inspect branch and upstream first. Never force-push a shared branch. Delete a topic only after its tip is reachable from a retained branch and no open PR depends on it.

1. Write down who encountered the issue by role, the task, evidence, acceptance examples, exclusions and a reviewer. Omit private conversations and personal identifiers. Agree on scope before feature implementation.
2. Start a fresh topic from the destination. Port only selected commits or files, retaining the destination README, AGENTS, workflows, release configuration and safeguards. Never merge the entire experiment or carry sample data, credentials or lab shortcuts forward. Include the origin SHA and decision in the PR.
3. Test with fictional data. Review access boundaries, stale writes, retries, accessibility and recovery. Pull requests run tests only. Return reproducible Canary fixes to feature. Send scope changes back to the user discussion.
4. Record the accepted Canary SHA, measurements, known gaps, backup evidence and rollback plan. Promote the exact tested application bundle through a reviewed PR. Confirm backup/current matches main before merging. Wait for the backup rotation to succeed before the next update. Never enable automatic production releases.

## Repository boundaries

Show-Day owns the desk, Worker, schema, catalog import and release checks. [Benewah County Fairbook](https://github.com/BenewahCountyFair/Benewah-County-Fairbook) supplies versioned reference material. Pin and validate its source, review changed labels and test historical data. No write-back. The separate clearteck.org repository owns the parent website. A shared domain or GitHub installation grants no reason to change that site. Use a separate issue and review for cross-repository work. Do not share credentials, database bindings, user records or deployment hooks between projects.
