# Show Day · 2.0-Skunkworks

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.
>
> Develop and test in **Codex Cloud** by default. Use **Codex Desktop** only when a task explicitly requires it. Record why Desktop is needed.

The owner-only test environment is at https://showday-2.clearteck.org. See [private testing](preview/README.md) for isolation, build and verification. Use fictional records only.

## Modular operations rehearsal

Use Node 24. No dependency downloads are needed.

```sh
node lab/serve.mjs
```

Open [Operations suite](http://127.0.0.1:8173/?suite). Set up a fictional fair, choose Enterprise to explore all 26 modules and add a published facility. Open **Visitor guide** in the same browser profile to try the public schedule, map and request form. Reload the staff tab after a request. See [the rehearsal and architecture guide](OPERATIONS.md).

This command builds the TypeScript modules and serves static files on loopback. The original desk at / and the classic workspace at /?classic remain separate. For Python static hosting run `node build.mjs` first. The browser stores all suite data locally. Use synthetic data only. No real identities, payment handling, multi-device connections or network replication are enabled.

## Local practice

Explore freely on a local machine. The public directory contains a standalone browser prototype. Serve this directory only on loopback. It keeps its own browser data and cannot connect to the private test databases.

```sh
python3 -m http.server 8173 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8173/ in a disposable profile. Keep this port separate from regular practice. Check a fictional save and reload, then confirm that adding ?shared=1 blocks startup. End with Ctrl+C.

Record a hypothesis, experiment, evidence and exit decision. Keep results here until Stuart manually authorizes release.

[Lab rules](AGENTS.md) · [Branch relationships](BRANCHES.md)
