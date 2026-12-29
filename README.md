# Show Day · Main · launch

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

This is the launch line. A merge updates Git history and the source backup. Production still requires explicit owner approval. Verify the deployed SHA independently of this README.

[Branch policy](BRANCHES.md) · [Contributor instructions](AGENTS.md)

## Application reference

[Contributor rules](AGENTS.md) · [Development workflow](docs/DEVELOPMENT.md) · [Release runbook](DEPLOYMENT.md)

Benewah County Fair indoor Open Class practice desk. Use synthetic records only. This baseline brings check-in, exhibitor management, judging, books, CSV reports, manual backups and a role-restricted shared API into one release. Publishing the static folder alone enables local practice only.

## Run a practice desk

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` and open [the local desk](http://127.0.0.1:8000/?desk=1). The [practice hub](http://127.0.0.1:8000/) has its own Q-101 sample and tutorial. Use HTTP on localhost or HTTPS. Opening the HTML file directly will prevent module loading.

1. Use fictional exhibitor 101. Select Adult → Baking → Class 6 - Pies → 1 · Apple. Fill the entry and description with anonymous details, then save tag 07002.
2. Enter another item under 07003. Use Edit exhibitor to fix the name or address across all linked tags.
3. Open Judging and type 07002, or center its five printed digits in the camera guide. Check the displayed tag. Tapping an award saves it immediately. Clear reopens judging. Camera recognition compares a local crop to digit templates. Use manual lookup whenever uncertain.
4. Correct the description and confirm the award stays. Change the class, tag, lot, division or exhibitor number and cancel the warning to retain the original. Confirming as admin clears the result and sends the exhibit back for judging.
5. Filter the desk by search, department or result. Books & awards prints the filtered entry book and shows results by class. Clear filters before running whole-fair totals. Report CSVs omit names and addresses but include exhibitor numbers and free text.
6. Open Backup & restore and save a private ZIP or full CSV. Rehearse restoration in a fresh browser profile before any reset.

The local desk uses IndexedDB on one browser origin and retains v0.2 practice records under Legacy Open and Junior. Close old v0.2 tabs before opening v0.3. Old clients don't check revisions. Other tabs and shared desks require manual refresh. A stale save is rejected. Record any unsaved changes before refreshing.

## Manual backup and recovery

Both backup buttons include **all** entries, names, addresses, five-digit tags, linked exhibitor numbers, categories and results, regardless of filters. The ZIP is unencrypted and contains one UTF-8 CSV named show-day-v03.csv. Store it privately. Keep the original file. Spreadsheet programs may remove leading zeros.

- Import the unmodified Show Day ZIP or its full CSV. If a ZIP has been repacked, extract its CSV first. Reports and legacy exports lack required information.
- Review counts, then confirm the restore on an empty desk. Validate the entry count, results and a few leading-zero tags. Nonempty restores, duplicate tags, invalid categories, inconsistent exhibitor details and damaged ZIPs are rejected before the data changes.
- The limit is 2,500 entries and 6 MiB per backup. Only local practice has a reset button. Shared restores require an admin and an empty database. For incident recovery, restore to an empty replacement environment and verify before switching.
- This is a current-record backup. It excludes event history, permissions and deployment configuration. There is no scheduled backup or remote file storage.

## Catalog and judging assumptions

The [linked schedule](https://github.com/BenewahCountyFair/Benewah-County-Fairbook/blob/c4ee0747804c39311c3f59ca95e592a83e5c20c9/Fairbook%20PDF/2026-Benewah-County-Fair-Schedule.pdf) covers August 17–23, 2026. The picker comes from the [2026 fairbook web source](https://github.com/BenewahCountyFair/Benewah-County-Fairbook/blob/c4ee0747804c39311c3f59ca95e592a83e5c20c9/WebVersion/src/content/fairbook-source.md) at the same revision. Regenerate with `python3 tools/catalog.py /path/to/fairbook-source.md > public/catalog.js` after verifying the source hash. Review catalog updates against existing backup labels before changing the pinned source.

- 946 selectable combinations include class-only entries, split flower sections, photography divisions, quilting sections and shared knitting lots. Repeated list numbers in youth photography were normalized to 1–18. Confirm the printed book, including Hobbies classes 8 and 9, both labeled Greeting Cards in the source.
- Adult American judging allows one each of First, Second and Third per displayed department and class, and at most two placements per exhibitor in that class. No award is a completed decision. Youth Danish judging allows repeated Blue, Red and White and one entry per exhibitor per displayed category. The antler category limit is also enforced.
- Estimated premiums assume $3/$2/$1 for the three colors or adult places. Confirm competitive grouping, category limits, ages, eligibility, special departmental rules, photo sizes, grand awards and payout policy with the superintendent before official use. Legacy samples contribute no dollars. Livestock, 4-H, booths and payment processing are outside this indoor baseline.
- Practice data stays visible to the local browser user. Local judging hides identity visually. The shared judge API omits name, address and exhibitor number. Keep entry text anonymous in both modes.

## Shared deployment

See [deployment guide](DEPLOYMENT.md). This branch does not deploy automatically. The walkthrough opens by default. Use `/?desk=1` for the full local desk. When the Worker and Access policy are configured, open `/?shared=1`. A failed shared request never falls back to local writes.

## Tests

Run `node --test tests/*.test.js` on Node 24. These tests use built-in SQLite, the same migration and SQL as D1, and generated test identities. No account credentials are needed.

With Python 3.12 in a virtual environment, run `python -m pip install -r requirements.txt`, `python -m playwright install chromium` and `python smoke.py`. The script starts a temporary HTTP server and exercises Chromium at 360 and 1280 pixels with simulated camera video. Set CHROMIUM to a browser executable if needed. The browser suite tests only loopback, including a simulated shared session that loses access.
