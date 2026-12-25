# P1 follow-up review

Feature 00f0bdd documents 2246a9c. Office administrators need responsive
routine operations and complete backups. Recorders need anonymous assigned
work and prompt revocation. At 2,500 entries the admin read returns 22,644
rows including immutable logs. Test that routine reads skip historical
versions, private exports reconcile to the full snapshot, stale pages stop,
and repeated isolated verification detects damage. Proposed reviewers are
the maintainer and office rehearsal lead. Exclude live changes, higher
limits, schema changes, scheduled storage and activation.

## Findings and corrections

* High · `tools/replacement.js` previously compared collection JSON without
  its SQLite primary key. Changing only a decision key still marked the
  replacement ready. Compare keys and contents row by row before committing
  readiness. Decode and validate the offline package once.
* High · `public/store.js` stopped all permission checks after a stale
  revision blocked writes. Recheck access even while a stale draft is open.
  Pending receipts still suppress polling. A manual refresh in
  `public/workspace.js` also carried a check-in across a replacement at
  equal revision and scope. Clear the old draft and request reconciliation
  when generation changes. Retain drafts on ordinary same-generation refresh.
* High · `server/db.js` loaded all versions and audit records on routine
  admin operations. The browser now requests X-Show-Day-View current for
  reads, writes and receipt checks. A partial book cannot be exported.
  Review loads one exhibit's versions on demand. Backups reconstruct both
  logs through admin-only GET /api/log, up to 250 records per page.
  Check permission, identity, generation, revision and totals before export.
  Legacy clients retain the complete desk contract. Restore checks the
  entire target for emptiness.
* Recorder startup now filters accepted sessions in SQLite and skips the
  exhibitor join. Assignment-changing writes still need a wider view.

## Local evidence

The upstream [push check](https://github.com/scc693/Show-Day/actions/runs/51843136667)
passed for 00f0bdd. It does not cover these changes. The baseline passed
69 tests. The audit added five Node regressions and loopback browser checks.
The separate practice script initially failed to find bundled Chromium.
It now honors CHROMIUM like smoke.py.

| 2,500 exhibits and 10,000 versions | Original result rows | Revised rows | Revised JSON bytes |
| --- | ---: | ---: | ---: |
| Routine admin | 22,644 | 5,070 | 2,236,662 |
| Recorder startup | 5,046 | 456 | 175,216 |
| Desk | 2,528 | 2,528 | 1,015,008 |

Run the checks in docs/p1.md. Measurement now has 32 cases including the
four current admin views. Result rows exclude scanned rows and billing.
The 10,000-entry fixture is storage-only. A separate synthetic loopback
export matched every collection after 81 log requests. Its 7,684,848 bytes
compressed to 280,879 in Chromium. A single offline replacement under
Node 24 with 64 MiB old space succeeded on both builds. Peak process RSS
fell from 205,552 to 150,716 KiB on the same input. This includes native
memory and does not establish Worker memory use.

## Release decision

Use a local topic from Canary-Build c7bf021 for qualification only. Preserve
the target's branch instructions, README, workflows, migrations and release
configuration. No schema change. Before activation drop the topic or revert
the port. After activation use the verified prior compatible Worker under
the release runbook, preserving the original database and receipts.

Hold production. Full decoded recovery exceeds the isolated shared 6 MiB
limit. Browser practice and offline SQLite do not establish hosted D1
recovery. Require a separately authorized isolated rehearsal including
interruption, reconciliation, activation and rollback. Record the exact
push run, signed-in devices, revocation and competing saves, export duration
under concurrent edits, sparse queue plans, D1 usage and latency. Admin
and desk still load all current entries, and backups assemble in browser
memory. A concurrent revision aborts export. Use a quiet window.
