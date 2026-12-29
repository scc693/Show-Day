# Show Day 2.0 operations rehearsal

**Local experiment, synthetic records only.** A fair manager can provision an independent workspace without a code edit. A gate worker can admit a pass while the office rehearses losing internet. A visitor can request space without seeing renter information on the guide. This experiment tests those behaviors on one computer. The simulated roles and visitor view share a browser origin and storage. They offer no protection from anyone with access to that browser.

## Run it

Use Node 24. From this folder run `node lab/serve.mjs` and open http://127.0.0.1:8173/?suite in a disposable browser profile. Keep the same hostname and port to return to these records. Stop with Ctrl+C. Use **Refresh** after changes in other tabs. A stale submission is rejected. Copy the draft before refreshing.

On Linux, an optional static rehearsal container uses the locally available `node:24-alpine` image with `docker compose up --pull never`. Its host networking serves only 127.0.0.1. Application state is kept in the browser, including across container restarts. The Compose file covers this local lab only.

## Rehearsal script

1. Choose **Set up a fair** and enter a fictional name, edition and IANA time zone. Enterprise enables all tools. Custom starts empty. **Administration** manages presets, individual tools, color, edition label, team and a second fair. An enabled dependent keeps its prerequisites on. No configuration action purges records. Choose a role with **Simulate account** to exercise its desk.
2. Add a published building in **Facilities**. Coordinates run from 0 to 100 across and down the schematic. Add a published event with setup and cleanup. Use a weekly count of 1 for a single event. All occurrences must fit. Times that cannot be uniquely represented during daylight saving transitions are rejected.
3. Open **Visitor guide**, select a map pin and submit a rental request. Refresh the office and open **Rentals**. A request has no priority over an existing booking. **Held** checks occupancy. Record the agreement reference before confirming. End or cancel the rental to release the slot. Use **Finance** with the same record ID as the reference for charges, deposits and refunds. Cash and external entries never initiate a payment. Keep card data out of every field.
4. Use a separate facility per campsite, booth or parking lot. **Campgrounds** reserves a single site. **Vendors** assigns a booth on approval. **Parking** enforces lot capacity on arrival. Add **Closures** for maintenance blocks. Work orders alone do not reserve space. Disabled tools retain their active blocks.
5. Enter staff contacts independently of sign-in assignments. For a volunteer shift, match the volunteer account field to a simulated Volunteer account. Assign a Judge account to each class. Add exhibitors and entries as staff. Check in an entry before recording a decision. The recorder sees the assigned tag and table. The office reviews, returns or releases the decision. **Reports** prints private books for each edition. For this experiment, every released ribbon or placing earns the class premium.
6. Issue a pass with a validity window and allowed use count. **Print pass** uses Code 39 with uppercase letters, digits, hyphens and dots. Use a keyboard scanner ending in Enter or type the printed issuance ID. Reprint older passes before use. Short codes are display labels only. A replacement carries forward the remaining admissions. Hardware and printed barcode reliability still require field testing.
7. Create a concession shift in **Concessions**, set its opening cash, assign an operator account and add **Products**. A sale reduces stock. Voiding an open-shift sale restores stock. Count the drawer to stop sales. A department manager or administrator reviews the variance and reconciles. Open another stand record for the next shift. Reports separate manual finance entries from ticket and stand totals.
8. Try projects with an existing task name as the prerequisite, vehicle fuel history, preventive maintenance, signed inventory changes and an incident. The dashboard flags outstanding requests, low inventory, due work, expired documents and unreconciled counts. Documents can carry one fictional attachment up to 1 MiB.
9. Schedule a window covering the present in **Administration**. Choose **Transfer to site**, then **Disconnect**. Operate the gate and submit another rental through the visitor guide. The guide uses the last cloud copy. **Reconnect** replicates the site journal, imports pending requests and checks the copies. Requests for a since-disabled module or withdrawn facility go to manual review. **Return to cloud** is explicit, even after the window expires.
10. Reconcile cash shifts and clear occupied parking before **New edition**. Check that prior books remain printable and that year-round resources persist. Create a second fair with the same tag numbers and verify separation.

## Recovery and archives

**Save backup** requires the cloud to own writes and both copies to agree. It includes operations, simulated accounts, document contents, manual review entries and the journal. **Recover a copy** verifies the digest and replays the journal into a new fair ID and generation. Original desks stay intact. The browser uses a 128 MiB limit for both saving and recovery, including recovery of legacy files. Each new backup retains attachment bytes only in the journal. These files are unencrypted. The digest detects damage, not malicious replacement. Use only trusted synthetic sources.

**Archive** stores original historical files separately. Import a synthetic v0.3 full CSV or ZIP, show-day/4 JSON or SDZ package with its original year. Search by year, name, number, tag, class or award. The first 100 matches display and the export includes every match. Preserve originals separately. Archive files and archive access events are outside the operations backup. A legacy current-record file has no decision history. Archive imports never populate active desks. The SDZ reader came from the local feature branch at 1cdb373.

For an offline SQLite rehearsal, run the following commands with unused filenames.

```sh
node lab/package.mjs create sample.sqlite "Meadow Fair" America/Los_Angeles 2027
node lab/package.mjs export sample.sqlite checkpoint.json
node lab/package.mjs recover replacement.sqlite checkpoint.json
```

The same recovery command accepts a browser rehearsal backup. Exporting a recovered database produces a package the browser can open. Use the operations backup for these commands. The reporting export is for inspection only.

## Architecture decisions

- Each installation has an immutable organization ID, database generation, edition history, role directory and enabled module keys. Module definitions declare fields, stage transitions, dependencies and season scope. The TypeScript core runs natively under Node 24. The browser build strips types without external downloads. Do not edit generated public/core files.
- The browser stores each installation in one IndexedDB record. A transaction reads the latest revision, checks the writer and actor, applies the command, journals its receipt and publishes the result together. An exact retry returns its existing receipt. Reused IDs with changed intent fail. Gate scans copy only the affected pass in the domain layer.
- The cloud and site simulations share an atomic local transaction during handoff. Revisions, generations and authority epochs fence stale writers. A returning replica must have a matching journal prefix, and completed replay must match the entire state. The pending request inbox is separate from confirmed capacity.
- The offline SQL harness uses a dedicated database per organization. Unique operation IDs and a sequential revision trigger guard the journal. A separate archive database holds originals, indexed listings and access events. A mocked D1 binding exercises the same repository contract. The in-process API takes a host-supplied identity and fair binding. It has no HTTP listener. The browser does not call this harness.
- The app keeps the existing loopback startup check, shared-mode rejection and connect-src restriction. Private preview assets, owner authentication, original desk records and other branches stay independent.

## Verification

```sh
node build.mjs
node --test tests/*.mjs
node preview/test.mjs
python tests/office.py
python tests/suite.py
node lab/measure.mjs
docker compose config --quiet
```

The Python tests use Playwright and /usr/bin/chromium. They reject off-origin requests. The suite also rejects fetch and XHR. The measurement tool directly constructs synthetic fixtures up to 25,000 exhibits, 15,000 participants and 100,000 passes. It measures one page and one scan in memory. It excludes storage, journal replay, contention, identity, network and rendering costs.

## Release gates still open

This work is a rehearsal of the 2.0 design. Keep real fairs off it. Review individual capabilities with department staff before independently porting them to feature. Use approved Canary rehearsals and the existing release and rollback process. Never merge the experimental branch wholesale.

- Replace simulated users with tenant-bound identity, guarded provisioning, revocable permissions, audited time-limited support, offline enrollment and independent public delivery. A separate visitor origin must receive published projections only. Add rate limiting and accessible anti-abuse controls.
- Replace browser snapshots and full SQL replay with indexed operational projections, bounded reads, atomic commands, immutable migrations and scheduled encrypted recovery. Provide private object storage and attachment validation. Rehearse archive transfer and read-only retention with the office.
- Qualify actual Cloudflare Workers, D1, R2 and background processing, plus a persistent self-hosted server with installation, upgrade and rollback. Implement authenticated site pairing, durable network transfer, crash recovery and physical writer fencing before distributed operation.
- Complete staff acceptance of each module. Current forms cover basic operations. Full exhibition rule parity, complex contracts, flexible premiums, detailed service intervals, equipment checkout, override policies and device integrations need further qualification or development. Rehearse outage recovery, accessibility, two-device races, paper fallback and the proposed simultaneous-device and admissions targets. No real pilot until the full suite passes.
