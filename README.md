# Show Day · Canary · stress testing and fixes

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

[Sign in to semi-live staging](https://showday-staging.clearteck.org/api/login) with an approved tester account. Use synthetic data. Merging here triggers a live staging build.

[Branch policy](BRANCHES.md) · [Contributor instructions](AGENTS.md)

## Application reference

[Contributor rules](AGENTS.md) · [Development workflow](docs/DEVELOPMENT.md) · [Release runbook](DEPLOYMENT.md)

Benewah County Fair · Indoor Open Class

**[Read the two-phone testing guide on GitHub](docs/staging-guide.md)** · [View the seven-page PDF](docs/Show-Day-SD8-staging-guide.pdf)

**[Sign in to shared staging](https://showday-staging.clearteck.org/api/login)**

Allow about 25 minutes. Use two phones, separate approved accounts and fictional records. Check that both phones show **Shared · admin** and a revision number. Tap **Refresh** to see the other phone’s changes. The guide includes one deliberate exception to test a conflicting save.

## Canary release line

The `Canary-Build` development branch includes SD8-01 and SD8-02. The shared desk uses protocol 5 and D1 migration `0005_receipts.sql`. Check the short SHA under Help against the active [staging health response](https://showday-staging.clearteck.org/healthz) and the successful Canary push run. Close older tabs before testing. **Practice only.** Production is unchanged and live fair use still needs approval.

- Check-ins, exhibit corrections, shift claims, booth reservations and class releases now have server receipts. A confirmed save shows its original fair-local time, even after another station saves.
- Desk users can correct descriptions without access to judging decisions. Changes that invalidate results still require an administrator.
- The health check now rejects incomplete migrations. The full JSON archive remains compatible with `show-day/4`.

## If a save is interrupted

| What you see | What to do |
| --- | --- |
| Draft | Review the fields before sending. A draft only lives on the open page. |
| Sending | Wait. Tap the save button only once. |
| Checking save | Reconnect and tap **Refresh**, or reopen shared staging on the same phone, browser and account. A matching tag alone cannot confirm who saved it. |
| Saved | Check the displayed fair time. The other phone can refresh to verify the record. |
| Needs review | Refresh and compare the record with the other tester before making a correction. |
| Paper log required | Record the action and time on a numbered sheet. Ask the office to reconcile it before re-entry. |

Keep browser storage intact while a save is uncertain. The device keeps a reference for receipt lookup. It does not queue form data for offline submission. Use **Office reconciliation** only after the office has accounted for the operation. This clears the device reference without changing the shared book.

## Local practice and development

[Open local practice](https://showday-staging.clearteck.org/) for a one-device drill. The plain root opens local records. Choose **Shared sign-in** to return to staging. Shared mode takes priority over local flags.

Run `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` and open [Show Day](http://127.0.0.1:8000/). The same interface handles check-in, judging, office work and hall operations. Help includes a six-step walkthrough. The old `/?desk=1` and `/?workspace=local` bookmarks open this interface too.

Local records stay in IndexedDB on this browser origin. Close old tabs first. The upgrade preserves existing desk data and marks previous awards as legacy. The former tutorial sample is no longer used. Local role preview is a simulation and gives no shared permissions.

The static development server has no Access login or shared API. The following rehearsal assumes an empty local workspace. For shared staging, follow the [two-phone guide](docs/staging-guide.md) and choose unused tags.

## Local rehearsal

1. In Maps add Hall A and Table 4. In Volunteers add a trained, active recorder with a unique Access subject ID. Use an invented ID locally. Add a qualified judge in Judges. Give both full availability in fair time.
2. In Schedule select Adult → Sewing → Class 4 - Quilts, the table and judge. Set one seat and a confirmed judge response. Publish and enable claims or assign a recorder.
3. In Check-in enter exhibitor 101 and tag 07002. Choose the same class, Section D. Paper Pieced, Lot 2 · Lap and Table 4. Verify the matched identity. Use Exhibitors for person corrections and Exhibits for individual records.
4. Use the assigned recorder profile, or Role preview locally. Claim the shift if needed. In Judging scan or enter the tag, draft a choice, and read it back before submission. The camera processes digits on the device.
5. In Review return a mistake with a reason. Have the recorder draft and confirm again. Mark decisions reviewed, verify totals and release the class. Missing entries block release. Withdrawn entries remain listed. Books counts these separately from present entries awaiting a result. If a reviewed choice is wrong, use Reopen with a reason and repeat the read-back before release. Books includes only published or legacy awards in its totals. Clear filters for whole-fair reports.
6. Use Maps to preview station moves. Vendors manages booth holds, assignments and arrivals separately. In Backups save a full copy. Verify it in a fresh browser profile.

## Backups

Keep unencrypted files private. Retain the **full JSON**, including potentially identifying history, for recovery. The v0.4 JSON archive includes the exhibit book, staff, judges, sessions, seats, settings, locations, decision history, vendors, reservations and operation history. Authentication settings, active logins, staff account links, SQL events and operation receipts are excluded. Revalidate identities and reactivate staff after recovery. Legacy CSV and ZIP files with `show-day-v03.csv` carry only the exhibit book and results. Spreadsheet software may strip leading zeros. Keep the original.

Restoration requires an empty target. Shared recovery additionally requires admin access and the isolated restore binding described in [DEPLOYMENT.md](DEPLOYMENT.md). The entry limit is 2,500. Shared recovery and legacy files are limited to 6 MiB. Full JSON backups up to 12 MiB can be saved and restored in an empty local browser profile on a trusted device. Keep the original workspace. Older builds cannot restore files over 6 MiB. Backups shows the size and flags local-only recovery. A full book with extensive decision history may reach the byte limit before the entry limit. A local reset clears the entire workspace. There is no automatic backup.

## Catalog and judging assumptions

The [linked schedule](https://github.com/BenewahCountyFair/Benewah-County-Fairbook/blob/c4ee0747804c39311c3f59ca95e592a83e5c20c9/Fairbook%20PDF/2026-Benewah-County-Fair-Schedule.pdf) covers August 17–23, 2026. The picker comes from the [2026 fairbook web source](https://github.com/BenewahCountyFair/Benewah-County-Fairbook/blob/c4ee0747804c39311c3f59ca95e592a83e5c20c9/WebVersion/src/content/fairbook-source.md) at the same revision. Regenerate with `python3 tools/catalog.py /path/to/fairbook-source.md > public/catalog.js` after verifying the source hash. Review catalog updates against existing backup labels before changing the pinned source.

- 946 selectable combinations include class-only entries, split flower sections, photography divisions, quilting sections and shared knitting lots. Repeated list numbers in youth photography were normalized to 1–18. Confirm the printed book, including Hobbies classes 8 and 9, both labeled Greeting Cards in the source.
- Adult American judging allows one each of First, Second and Third per displayed department and class, and at most two placements per exhibitor in that class. No award is a completed decision. Youth Danish judging allows repeated Blue, Red and White and one entry per exhibitor per displayed category. The antler category limit is also enforced.
- Estimated premiums assume $3/$2/$1 for the three colors or adult places. Confirm competitive grouping, category limits, ages, eligibility, special departmental rules, photo sizes, grand awards and payout policy with the superintendent before official use. Legacy samples contribute no dollars. Livestock, 4-H and payment processing are outside this indoor baseline.

## Local verification

Run from the repository root with Node 24 and Python 3.12. The synthetic sizing drill checks 20, 500 and 2,500 entries, six classes, eight recorders and twelve vendors. It verifies counts and restored records, and rejects entry 2,501. It measures local recovery only. Hosted latency and concurrent devices need separate rehearsals.

```sh
node --test tests/*.test.js
node tools/rehearsal.js
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m playwright install chromium
.venv/bin/python smoke.py
git diff --check
```

The browser suite starts an ephemeral loopback Worker harness with synthetic Access identities, SQLite and a separate recovery database. It refuses external target URLs. See the [current readiness log](docs/readiness-progress.md), [deployment instructions](DEPLOYMENT.md) and [historical v0.4 ledger](docs/v0.4-progress.md).
