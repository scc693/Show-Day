# Show Day · 2.0-Skunkworks

The owner-only test environment is at https://showday-2.clearteck.org. See [private testing](preview/README.md) for isolation, build and verification. Use fictional records only.

## Local practice

Explore freely on a local machine. The public directory contains a standalone browser prototype. Serve this directory only on loopback. It keeps its own browser data and cannot connect to the private test databases.

```sh
python3 -m http.server 8173 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8173/ in a disposable profile. Keep this port separate from regular practice. Check a fictional save and reload, then confirm that adding ?shared=1 blocks startup. End with Ctrl+C.

Record a hypothesis, experiment, evidence and exit decision. A promising result starts a new scoped proposal on feature. Bring over only the selected implementation and tests.

[Lab rules](AGENTS.md) · [Branch relationships](BRANCHES.md)
