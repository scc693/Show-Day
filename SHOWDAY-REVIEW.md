# Show Day 2.0 review

Reviewed [2.0-Skunkworks at 1e71c1a](https://github.com/scc693/Show-Day/tree/1e71c1a1b99e8022bad2ca4ae22c79d63515e00b) with Node 24 and Chromium on loopback. All records were fictional. No deployment or database changes. The hosted page returned Cloudflare Access, so the deployed revision and bindings remain unverified.

## Implementation follow-up

The findings below describe the reviewed revision. Commit f5049c3 addresses the five defects. The reproduction scripts now assert successful behavior, including legacy recovery, a full browser download and restore over 32 MiB, and stale-tab rejection. Reprint passes issued before the change. Their short codes remain display labels.

See the [operations storage rehearsal](server/README.md) for the separate server interface, local measurements, import procedure and rollback limits. Browser development remains local to each profile.

## Findings in priority order

### 1. High — backup downloads can be impossible to recover

`src/backup.ts:11–15`, `public/suite.js:364–374`, `src/domain.ts:320–326`

Thirteen permitted 1 MiB text attachments produced a 36,372,333-byte backup. Each attachment appears in both the current state and its add command, with base64 overhead. Save has no corresponding limit, but Recover rejects anything over 33,554,432 bytes before reading the file. Clearing the browser after a successful download could leave a user without a usable restore path.

Store attachments once, share a size policy between export and recovery, and provide recovery for existing oversized files. Test a full download and restore across the threshold, including attachment contents. Until fixed, verify recovery in a disposable profile before clearing data.

### 2. High — reusing a pass code lets an old printout consume a new admission

`src/domain.ts:45–46,105–107,330–341`, `public/suite.js:337–342`, `public/passes.js`

Issue A1, start another edition, issue A1 again, then scan the first printout during the second pass's validity. Both barcodes encode only A1. The current-edition lookup decrements the second pass. The date printed on the first pass is never consulted. A legitimate holder can lose their only admission.

Use a unique immutable scan identifier per issuance, including replacements. Keep short codes for display. As an interim measure, prevent code reuse across editions. Test old, replaced and current printouts together.

### 3. Medium — seasonal records can permanently block facility archiving

`src/domain.ts:45–50,108,259,304–309`

Issue a parking permit, leave it unparked and start a new edition. The permit disappears from Parking and cannot be cancelled through the current-record lookup. Archiving its lot still fails with “Active commitments remain” because the guard examines every edition. Unfinished vendor allocations have the same code path.

Require resolution of outstanding seasonal commitments during rollover or expire them explicitly, then scope the archive guard accordingly. Preserve year-round bookings, including disabled modules.

### 4. Medium — a stale tab silently replaces the operating window

`public/suite.js:402–413`, `public/vault.js:28–31`

Open Schedule window in two tabs. Save a 2028 window in the first and a 2029 window in the stale second tab. Both report success. Refresh shows only 2029. This setting controls when authority can transfer to the site. The transaction checks owner and authority but has no check against the window the editor originally saw. Normal command revision checks do not cover this direct write.

Compare the original window and authority epoch inside the transaction or version the setting. Require refresh on conflict. Checking the fair revision alone is insufficient because saving a window does not increment it.

### 5. Low — a valid opening float plus sales can exceed the drawer input range

`src/domain.ts:85–88,157–160,173–175,231–235`

An opening float of 9,999,999.99 and a 1.00 cash sale are both accepted. Counting the correct 10,000,000.99 total fails the seven-digit money validator. The cashier must enter an inaccurate count to proceed. Use a separate aggregate limit with safe integer cents, or enforce a consistent maximum before accepting a sale.

## Storage and code quality

The private bootstrap selects the operations suite by default (`preview/start.js:5–11`). Its reads and writes use IndexedDB (`public/vault.js`). Cloud and site share one browser installation. A visitor using a different profile cannot see that fair. The older desk uses the PINE and CEDAR routes (`preview/worker.mjs:85–86`). Those routes and their schema cover a different data model. The lab D1 adapter is exercised with mocks and is absent from the suite's runtime path. This matches the stated local-only scope.

Before adding D1, define a server-side command boundary with authenticated membership, separate public projections, per-fair revision checks and idempotent retries. Keep existing desk data isolated. Plan explicit import and rollback for local records. Avoid copying the lab repository's full journal replay into every request (`lab/repository.mjs:17–40`). Benchmark scan latency with realistic histories and use verified checkpoints or indexed current records. Keep attachments separate from frequently read state.

The pure domain functions made edge cases easy to test. Two maintenance risks are the duplicated workflow rules in `public/suite.js:123–143` and `src/domain.ts:180–265`, and the direct settings writes outside the normal command path. Share action eligibility between rendering and validation, retaining independent enforcement at write time.

## Verification

Passed 13 domain tests, 3 platform tests, preview checks with mocked Access and in-memory databases, and the existing suite browser rehearsal. Browser tests intercepted requests and rejected external calls. The custom scripts assert the observed failures and should be inverted when converted to regression tests. Run from the reviewed branch root with Node 24, Python Playwright and Chromium at /usr/bin/chromium.

```sh
node build.mjs
node tests/domain.mjs
node tests/platform.mjs
node preview/test.mjs
python tests/suite.py
node review-repro.mjs
python review-tabs.py
```

The custom backup test measures the serialized snapshot against the UI limit. The pass test feeds the encoded string directly to the domain scanner. Neither requires physical hardware. This was a targeted review, without exhaustive coverage of all 26 modules.
