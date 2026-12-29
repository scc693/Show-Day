# Show Day · Skunkworks

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Explore freely on a local machine. This branch contains a standalone browser prototype. No Worker, CI workflow, deployment manifest or shared backend is included. GitHub stores the source. Run it only on your own loopback server.

```sh
python3 -m http.server 8173 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8173/ in a disposable profile. Keep this port separate from regular practice. Check a fictional save and reload, then confirm that adding ?shared=1 blocks startup. End with Ctrl+C.

Record a hypothesis, experiment, evidence and exit decision. A promising result starts a new scoped proposal on feature. Bring over only the selected implementation and tests.

[Lab rules](AGENTS.md) · [Branch relationships](BRANCHES.md)

## P1.1 loopback rehearsal

The Canary rehearsal used one admin identity. Check-in and recorder behavior still need live verification with separate approved accounts. This lab exercises the expected revision contract with fictional accounts and disposable state.

From this worktree, run the HTTP rehearsal and then audit the practice browser with Python 3.12, Playwright and Chromium already available locally.

```sh
node --test tests/p11-loopback.test.mjs
python3.12 tools/verify-practice.py
```

The Node test binds an ephemeral port on 127.0.0.1 and exercises only `GET /lab/revision`. A custom header selects an invented account in the fixture. The test driver changes the fixture in memory. There is no HTTP mutation route. Checks cover two desk identities, private scope, committed revision changes, recorder acceptance and handoff, confirmation and cancellation, suspension, expiry, training, and role changes at equal revision. Conditional requests trigger fresh eligibility checks and all responses carry `Cache-Control: private, no-store`.

The browser audit uses a separate static loopback server and disposable contexts at 360 and 1280 px. It verifies local practice startup, Refresh, the existing fetch restriction and the shared-flag startup guard, then checks that the server saw zero API requests. The browser never contacts the mock.

These results describe a mock and local practice. Live Access, deployed Worker headers, independent signed-in stations and physical devices still require a Canary rehearsal.
