# Show Day · Skunkworks

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Explore freely on a local machine. This branch contains a standalone browser prototype. No Worker, CI workflow, deployment manifest or shared backend is included. GitHub stores the source. Run it only on your own loopback server.

```sh
python3 -m http.server 8173 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8173/ in a disposable profile. Keep this port separate from regular practice. Check a fictional save and reload, then confirm that adding ?shared=1 blocks startup. End with Ctrl+C.

Record a hypothesis, experiment, evidence and exit decision. A promising result starts a new scoped proposal on feature. Bring over only the selected implementation and tests.

[Lab rules](AGENTS.md) · [Branch relationships](BRANCHES.md)
