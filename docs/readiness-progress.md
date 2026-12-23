# Shared save readiness · practice only

Cloud snapshot of integration/v0.4 at d8966cbdb1fae3eed6de2e98affbedef7439c133.
GitHub listed no newer commits. Verified all 37 blobs from its recursive tree.
Baseline protocol 4, schema 0001–0004, show-day/4 JSON and legacy ZIP/CSV.
2026 catalog has 946 options, fairbook source blob dd5702e0f61a5110d405a395b7eece08d5a1c40b.
Node 24.22.3 passed 21 tests with --test-isolation=none. Python 3.12.14,
Playwright 1.56.0 and system Chromium 156.0.8078.79 via CHROMIUM.

## Prerequisites
Baseline browser A–G exited successfully with a dialog-close warning. Tightened
local completion assertions. Reproduced signed desk submit timeout and partial
schema HTTP 200. After role guard and schema checks, 22 Node tests and browser
A–G passed including signed desk edit, blocked tag change and admin correction.

## SD8-01
A–G and 22 Node checks passed with transient correlated acknowledgments.
The browser lost the actual 07002 response after commit, retained fields and
showed Checking save. The separate pre-send block created no practice database.
Restart confirmation and paper fallback depend on SD8-02 below.

## SD8-02 · shared save design

- Apply 0005 once per single-fair database after 0001–0004. Keep the original
  migrations immutable. Health checks required table, index and trigger names,
  key columns and the single generation row. It does not certify D1 behavior or
  compare every SQL definition.
- All shared writes require protocol 5, a UUID v4 operation ID, current scope
  and database generation. Reload old clients. Keep the global revision.
  Each new correction gets a fresh ID. Same-origin authenticated JSON POST
  /api/receipt checks current access, including accepted shift ownership.
  A hit or an exact retry returns the original acknowledgment with a fresh
  role-filtered view. A miss has a null acknowledgment and is inconclusive.
- Durable actions are save (including correction), claim, reserve and release.
  Scope hashes the 2026 fair, origin, Access subject and role. Each receipt
  records scope, ID, target, canonical SHA-256 intent digest, revision, UTC
  time and original zone. The digest includes action and target inputs but
  excludes protocol, revision, scope, generation and operation ID. No request
  bodies or private snapshots are stored in receipts.
- Other writes receive only a direct correlated acknowledgment. These are
  person, status, restore, recover, staff, judge, session, assign, handoff,
  accept, takeover, location, move, vendor, draft, submit, return, review,
  reopen and zone. Review any ambiguous outcome with the office. Reset is
  practice-only. No offline queue, automatic replay or background sync.
- Shared localStorage contains only versioned scoped operation references,
  fingerprint, original revision, generation, start time and retry stop flag.
  The practice database is separate. Refresh, reopening and reconnect check
  references with up to three lookups per ID, jitter and increasing delays.
  Only a volunteer-confirmed identical new check-in can retry within 24 hours
  after an inconclusive lookup at the same revision. No automatic retries of
  writes. The client window is a proposed safety limit, not a server expiry.
  No receipt purge is implemented. Retain receipts beyond the window and
  through all reconciliation. Storage eviction or switching browsers requires
  manual reconciliation. Only in-page fields are retained, never form bodies
  across a restart.
- Keep full private show-day/4 JSON for application recovery. Legacy ZIP
  (show-day-v03.csv) and CSV cover entries and awards only. All are unencrypted.
  JSON includes history with actor identifiers and deactivates staff. It does
  not restore Access configuration, the SQL event stream, generation or receipts.
  Isolate the old database read-only. Use a distinct empty migrated target
  with a fresh generation. For every pre-restore unknown, compare the original
  receipt/event and history with the restored data and numbered sheet. Record
  the outcome and a second reviewer before clearing a device reference or
  authorizing a new entry. Never infer failure from a missing receipt. On the
  same origin a generation change blocks old references for review. On a new
  origin inventory old devices separately before cutover. Office confirmation
  is procedural and does not grant additional server permissions.

## Historical SD8 staging rollout · practice only

The tested SD8 application tree was deployed to [shared staging](https://showday-staging.clearteck.org/api/login).
The Worker release value `662f2a3` identifies the local build. The six Worker modules match
[Canary-Build commit 6766fc1](https://github.com/scc693/Show-Day/commit/6766fc174f1d3027858633bcc9760069079d6d76).
A staging-only admin setting extends the existing role map. Keep both the
Access allowlist and Worker roles current. Keep tester addresses out of Git.

The staging D1 export completed before migration 0005. Exhibit and event
counts were unchanged after migration. Database integrity, foreign keys and
the schema queries used by the health check passed. Unsigned requests to
the login, desk, receipt, health and workspace routes redirected to Access.
The authenticated health response and two-device sign-ins remain unverified.

Use the [two-phone guide](staging-guide.md) to record device results. Pending
work includes hosted contention and network loss, recorder permissions,
isolated recovery, office PC and printer checks, volunteer rehearsal, load
testing and sign-off. Keep `ISOLATED_RESTORE=yes` limited to a separate empty
recovery target. Production is unchanged. The v0.8 milestone remains open.

## Cloud verification · synthetic only

From repository root with the pinned Playwright environment activated.

- `node --test tests/*.test.js` passed 31/31 with zero skips. Also ran
  `node --test --test-isolation=none tests/*.test.js` for individual counts
  when the sandbox reported only file wrappers. Normal isolation and Chromium
  used the cloud runner with local loopback enabled.
- `CHROMIUM=/usr/bin/chromium python smoke.py` exercised the unified
  workspace at 360 and 1280 pixels, synthetic signed profiles, SQLite,
  IndexedDB upgrade and legacy ZIP. Browser time was New York. Lookup
  confirmed the original Pacific timestamp after discarding a committed
  07002 response, a competing volunteer, another write, account switch and
  reload. A separate blocked request retained the draft, rejected changed
  intent and reused its original ID when explicitly retried. Simulated
  storage failure required numbered paper without a POST.
- A–G covered the hall and open seat, 07002, recorder eligibility and last
  seat, blind First, return and corrected Second, release and reports, Table 4
  to 5, B2 assigned, B3 held and full JSON recovery in isolated SQLite.
- Separate forced concurrent check-in verified one exhibit, SQL save event,
  application save history entry and receipt. Also exercised late rollback,
  paused and transferred assignments, replays of each protected action,
  competing B2, changed intent, damaged archives and a new generation.
- `git diff --check` and clean-base `git apply --check` are the patch gates.
  These local results predate the GitHub push and staging rollout above.
