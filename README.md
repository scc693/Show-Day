# Show Day v0.4.0

Benewah County Fair · Indoor Open Class. Local release candidate for synthetic rehearsals. Live use is on hold pending staging and device verification.

## Open Show Day

Run `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` and open [Show Day](http://127.0.0.1:8000/). The same interface handles check-in, judging, office work and hall operations. Help includes a six-step walkthrough. The old `/?desk=1` and `/?workspace=local` bookmarks open this interface too.

Local records stay in IndexedDB on this browser origin. Close old tabs first. The upgrade preserves existing desk data and marks previous awards as legacy. The former tutorial sample is no longer used. Local role preview is a simulation and gives no shared permissions.

On a configured Worker, use **Shared sign-in** through `/api/login` to open `/?shared=1`. Shared takes priority over every local flag. The static development server has no Access login or shared API. Refresh manually to see another device's saves. For shared check-in, shift claims, reservations and class release, wait for **Saved** with the original server time in the fair zone. **Checking save** means the outcome is unknown. Refresh or reopen under the same account on the same device to check the operation. A matching tag alone cannot confirm your save. Refresh retains a new check-in draft in the open page. Other unsaved forms ask before discarding changes.

For **Needs review**, compare the refreshed record with the office before proceeding. For **Paper log required**, use a numbered sheet, record the action and time, and have the office reconcile before re-entry. Do not clear browser storage or resubmit uncertain work from a second device. Only use Office reconciliation after the office has accounted for the operation. This clears a device reference and writes nothing to the shared book. See [readiness and limitations](docs/readiness-progress.md).

## Run a rehearsal

1. In Maps add Hall A and Table 4. In Volunteers add a trained, active recorder with a unique Access subject ID. Use an invented ID locally. Add a qualified judge in Judges. Give both full availability in fair time.
2. In Schedule select Adult → Sewing → Class 4 - Quilts, the table and judge. Set one seat and a confirmed judge response. Publish and enable claims or assign a recorder.
3. In Check-in enter exhibitor 101 and tag 07002. Choose the same class, Section D. Paper Pieced, Lot 2 · Lap and Table 4. Verify the matched identity. Use Exhibitors for person corrections and Exhibits for individual records.
4. Use the assigned recorder profile, or Role preview locally. Claim the shift if needed. In Judging scan or enter the tag, draft a choice, and read it back before submission. The camera processes digits on the device.
5. In Review return a mistake with a reason. Have the recorder draft and confirm again. Mark decisions reviewed, verify totals and release the class. Missing entries block release. Withdrawn entries remain listed. Books includes only published or legacy awards in its totals. Clear filters for whole-fair reports.
6. Use Maps to preview station moves. Vendors manages booth holds, assignments and arrivals separately. In Backups save a full copy. Verify it in a fresh browser profile.

## Backups

Keep unencrypted files private. Retain the **full JSON**, including potentially identifying history, for recovery. The v0.4 JSON archive includes the exhibit book, staff, judges, sessions, seats, settings, locations, decision history, vendors, reservations and operation history. Authentication settings, active logins, staff account links, SQL events and operation receipts are excluded. Revalidate identities and reactivate staff after recovery. Legacy CSV and ZIP files with `show-day-v03.csv` carry only the exhibit book and results. Spreadsheet software may strip leading zeros. Keep the original.

Restoration requires an empty target. Shared recovery additionally requires admin access and the isolated restore binding described in [DEPLOYMENT.md](DEPLOYMENT.md). Limits are 2,500 entries and 6 MiB per archive. A local reset clears the entire workspace. There is no automatic backup.

## Catalog and judging assumptions

The [linked schedule](https://github.com/BenewahCountyFair/Benewah-County-Fairbook/blob/c4ee0747804c39311c3f59ca95e592a83e5c20c9/Fairbook%20PDF/2026-Benewah-County-Fair-Schedule.pdf) covers August 17–23, 2026. The picker comes from the [2026 fairbook web source](https://github.com/BenewahCountyFair/Benewah-County-Fairbook/blob/c4ee0747804c39311c3f59ca95e592a83e5c20c9/WebVersion/src/content/fairbook-source.md) at the same revision. Regenerate with `python3 tools/catalog.py /path/to/fairbook-source.md > public/catalog.js` after verifying the source hash. Review catalog updates against existing backup labels before changing the pinned source.

- 946 selectable combinations include class-only entries, split flower sections, photography divisions, quilting sections and shared knitting lots. Repeated list numbers in youth photography were normalized to 1–18. Confirm the printed book, including Hobbies classes 8 and 9, both labeled Greeting Cards in the source.
- Adult American judging allows one each of First, Second and Third per displayed department and class, and at most two placements per exhibitor in that class. No award is a completed decision. Youth Danish judging allows repeated Blue, Red and White and one entry per exhibitor per displayed category. The antler category limit is also enforced.
- Estimated premiums assume $3/$2/$1 for the three colors or adult places. Confirm competitive grouping, category limits, ages, eligibility, special departmental rules, photo sizes, grand awards and payout policy with the superintendent before official use. Legacy samples contribute no dollars. Livestock, 4-H and payment processing are outside this indoor baseline.

## Local verification

Run from the repository root with Node 24 and Python 3.12.

```sh
node --test tests/*.test.js
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m playwright install chromium
.venv/bin/python smoke.py
git diff --check
```

The browser suite starts an ephemeral loopback Worker harness with synthetic Access identities, SQLite and a separate recovery database. It refuses external target URLs. See the [release ledger](docs/v0.4-progress.md) for evidence and open decisions.
