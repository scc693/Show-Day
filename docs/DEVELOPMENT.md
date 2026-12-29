# Developing Show Day

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Show Day supports an indoor fair office, check-in desks and judging recorders. A fast rehearsal on a laptop is useful. Fair readiness also depends on what two people see after a disputed save, a lost connection or a restore.

## Branch and release workflow

```mermaid
flowchart TD
  S[Local skunkworks] -->|Scoped idea| A[Feature development]
  U[End user discussion] --> A
  A --> B[Tests and pull request]
  F1[Bug fix] --> B
  B --> C[Reviewed Canary-Build merge]
  C --> D{Exact push SHA passed?}
  D -->|No| E[Stop and fix]
  D -->|Yes| F[Workers Builds staging release]
  F --> G[Verify identity and rehearse through Access]
  G --> H{Staging accepted?}
  H -->|No| E
  H -->|Yes| I[Promotion PR and backup check]
  I --> T[Rotate backup after merge]
  T --> J[Verify main SHA and matching bundle]
  J --> K{Owner approves this release?}
  K -->|Yes| L[Manual production release and verification]
  K -->|No| M[Leave production unchanged]
```

1. Fetch origin and inspect `git status --short --branch`. Follow [the branch policy](../BRANCHES.md). Branch from origin/feature for feature work and origin/Canary-Build for staging fixes. Use a descriptive name such as `work/revision-check`. For a production-line repair, start from `origin/main`, agree on its scope and port the regression to Canary.
2. Describe the affected user, expected behavior, reproduction steps and acceptance checks. Identify data read, data changed and what happens if the connection drops halfway through.
3. Implement the smallest independently testable slice. Cover the previous failure, normal path and a denied or interrupted path. Review both the staged and unstaged diff. Commit and push the branch before requesting a hosted test.
4. Open a pull request with the exact base, before/after behavior, touched roles, tests, compatibility and recovery plan. Keep changes to SQL, authorization, deployment and backup formats easy to review. Recheck CI after any new commit. Never push directly to a deployment branch to bypass review.
5. Verify the merged SHA on GitHub, review the push run and follow [the deployment runbook](../DEPLOYMENT.md). Production has a separate approval step. Record evidence for each environment, including failed and pending checks.

## Preferred data flow

This is the design standard for new shared work. The current Canary implementation still reads the full state for routine operations. P1 moves one operation at a time to this design. Scheduled offsite copies are a later, separately approved step.

```mermaid
flowchart TD
    A[Volunteer or administrator] --> B[Cloudflare Worker]
    B --> C{Requested operation}
    C --> D[Revision check]
    C --> E[Individual exhibit]
    C --> F[Assigned judging session]
    C --> G[Office reports]
    D --> H[(D1 database)]
    E --> H
    F --> H
    G --> H
    H --> I[Scheduled backup process]
    I --> J[Compressed archive]
    J --> K[Backblaze B2]
    J --> L[Manual download]
```

| Operation | Server responsibility | Avoid |
| --- | --- | --- |
| Revision check | Verify current role and assignment, then send the minimum change signal and recovery generation | Sending all exhibits or history on a timer |
| Exhibit | Use indexed tag or stable ID and authorize linked corrections | Loading every exhibitor to open one tag |
| Assigned session | Check the current accepted seat and scope. Return only anonymous assigned entries | Trusting browser filters or exposing people through logs or search |
| Office reports | Enforce role, use bounded pages and reconcile aggregates at one revision | Rebuilding the whole fair on every keystroke |
| Backup | Read a consistent snapshot, validate counts and test a private restore | Putting credentials in a browser or claiming an untested archive is recoverable |

Keep reporting and backup jobs separate from ordinary writes. Retain manual export and numbered paper fallback. No scheduled B2 integration is enabled by this policy.

See [P1 revision checks and measurements](p1.md) for the endpoint contract, local evidence and rehearsal plan.

## Reproduce the checks

Use Node 24 and Python 3.12 at repository root. There are no application npm dependencies. Use a disposable browser profile and fictional data.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m playwright install chromium
node --test tests/*.test.js
.venv/bin/python smoke.py
git diff --check
git diff --cached --check
```

Run `node tools/rehearsal.js` on Canary to check 20, 500 and 2,500 entries, reconciliation and recovery size. For manual practice, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory public`. [Local practice](http://127.0.0.1:8000/) uses browser storage. The legacy main desk uses `/?desk=1`. The Python static server cannot exercise shared authentication. GitHub runs the Node and Playwright checks on pushes and pull requests. The browser harness manages its own loopback environment.

## Rules at the desk

- Make the active mode, role, revision, pending saves and failures visible. Test at phone and laptop widths with touch, keyboard, labels and readable contrast. Keep a manual alternative to camera recognition.
- Never rely on a hidden button for permission checks. Derive identity from Access, fail closed on missing configuration, enforce least privilege and clear inaccessible views immediately. Do not share a recorder's colleague list or unrelated exhibits.
- Normalize input once. Preserve five-digit tags as strings. Keep stable IDs through edits. Require confirmation and review when a correction changes judging eligibility. Keep draft, reviewed and released decisions distinct.
- Keep the revision guard, business mutation, history and required receipt in one atomic transaction. Preserve uniqueness and stale-write behavior under concurrency. Receipt lookup must recheck permission and generation. A matching tag alone cannot settle a lost response.
- Preserve dirty fields during refresh. Reconcile unresolved saves before accepting another conflicting action. Honor revoked access immediately. Use numbered paper and office reconciliation when certainty is impossible.
- Review indexes and query plans with realistic history. Measure rows read, rows written, response bytes and latency by role. Treat a higher quota, an external backup destination and smaller requests as separate decisions.
- Rehearse migrations on isolated copies. Verify legacy records and permissions. Restore only to an empty isolated target. A file download proves export. A fresh restore with matching totals and links proves recovery.

## Pull request evidence

Include the base and head, reproduction, impact on each role, browser widths and test results, API or schema changes, bytes or query counts for changed data paths, previous compatible version and outstanding manual tests. Record failed checks alongside successful ones. Keep personal details and private artifacts outside GitHub.
