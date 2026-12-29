# Operations storage rehearsal

Gate staff need a consistent admission result across repeated submissions, even when many passes have already been issued. Office staff need a recoverable copy of each fair and its private documents.

The browser and private preview continue to use IndexedDB. This directory has no startup hook, route, credential, network client, deployed binding or shared mode. Keep PINE, CEDAR, the lab journal and historical desk archives separate. Use synthetic records and local mocks on this branch.

## Integration contract

- The host supplies a dedicated D1-compatible database initialized with `001-suite.sql` and a private Backblaze B2 bucket via a preconfigured S3-compatible client. The client must support promise-based `putObject`, `getObject` and response body `transformToByteArray`. See `lab/suite-fixture.mjs` for a complete in-memory example.
- Construct `suiteStore(db, objects(client, bucket))` in trusted server code. Keep provisioning, backup and recovery methods private. A host chooses the fair from trusted routing and calls `store.boundary(fair, authenticate)`. The injected authenticator must verify the session, expiry and tenant and return `{fair, account}` or reject. Never derive it from a submitted command or a simulated browser account.
- Expose only `publicGuide()` to a separate public reader. It selects facilities, closures and events and applies the publication rules. Keep private session, records, attachment and execute methods behind authentication. The host remains responsible for origin checks, rate limits, request size limits, private no-store responses and safe error mapping. Public rental intake remains local.
- Build commands using the session's fair, generation, epoch and revision. Retain the operation UUID and identical JSON for a retry. A changed payload or account cannot claim a prior receipt. Refresh and review a stale draft before submitting a new operation. Site transfers require separate verified pairing and are rejected by this boundary.
- A consistent read supplies current membership and records. Scans select one issuance by fair and ID. Each write batch inserts the operation first. The revision trigger and unique keys reject races before the head and changed records commit together. Ordinary requests never replay history. General commands still load all current rows. Membership, editions and judging decisions remain in the head. Measure and partition these before exceeding D1 limits.
- Document bytes go to a fair-specific content key and are read back and checked before a reference commits. A failed database write can leave an unreferenced object. Retain objects until a maintenance inventory checks live references, in-flight writes and retained backups. Never make the bucket public.

## Import, verification and rollback

1. Reconcile both replicas, return authority to cloud, pause edits and save a browser backup. Preserve the original and verify recovery in a disposable profile. Inventory separate historical archives and access logs independently.
2. In a **disconnected staging database**, call `store.importCopy(file)` with the trusted parsed browser backup. Recovery verifies the digest, replays commands under the original identities, assigns a new fair ID and generation, preserves the review queue and verifies a fresh backup. Reject a partial import and quarantine the staging database on any failure. Import spans multiple transactions. Keep its routing disabled.
3. Compare inventory, decisions, cash totals, pass balances, document bytes, pending reviews and final revision. A branded copy adds a rename command. Recheck the operating window. Reprint legacy short-code passes. Never authorize simulated identities in a live tenant. Before any future promotion require approved identity mapping, a new authenticated owner and a review of every membership and assignment.
4. For a recovery drill, retain the digest returned by `store.backup(fair)` with the fair ID, initial owner and checkpoint revision in a protected inventory. The offline job compares replayed receipts and rows with the database and verifies the uploaded archive. Run `store.recover(fair,digest,initialOwner)` into another isolated copy. The archive includes document contents and follows the browser's 128 MiB policy. Larger histories need streaming, chunked backups and bounded maintenance jobs before rollout.
5. Before cutover, rollback means keeping the original writer and discarding the staged routing. After any future cutover, fence writes first, retain both copies, export and reconcile intervening commands, verify the chosen checkpoint, then enable exactly one writer with a fresh generation. Never blindly reopen an older writer.

## Local verification

Run Node 24 from the repository root.

```sh
node build.mjs
node --test tests/*.mjs
node preview/test.mjs
node review-repro.mjs
python tests/suite.py
python review-tabs.py
node lab/measure-storage.mjs
```

The benchmark seeds issuance rows and receipts directly in SQLite and times 100 distinct admissions at each size. It includes request parsing, mocked authentication, indexed lookup, domain validation, fingerprinting and transactional persistence. It excludes network, real identity verification, device input, concurrent queues and rendering.

Live D1/B2 compatibility, Worker resource limits, identity integration, distributed fencing, encrypted scheduled backups, retention and disaster recovery still require qualification on an independently approved port. No automatic switch or deployment is included.

One local Node 24 run produced these timings. Repeat on the target runtime before setting service objectives.

| Passes issued | Operations after scans | Median ms | 95th percentile ms |
| ---: | ---: | ---: | ---: |
| 1,000 | 1,100 | 0.395 | 0.736 |
| 10,000 | 10,200 | 0.378 | 0.626 |
| 100,000 | 100,300 | 0.448 | 1.887 |
