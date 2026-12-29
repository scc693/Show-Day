# Show Day · Feature · end-user development

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Build only work tied to an actual fair-office, volunteer or recorder discussion. Keep this lane off hosted environments. Use the local instructions below and fictional examples.

[Branch policy](BRANCHES.md) · [Contributor instructions](AGENTS.md)

## Feature brief

- **Discussion** — date, role and task, with a link to an approved, sanitized issue.
- **Problem** — what failed and how the person works around it today.
- **Scope** — smallest change, exclusions and behavior when the network drops.
- **Acceptance** — example input, expected result, privacy and accessibility checks.
- **Review** — feedback, decision, test results and Canary rehearsal owner.

Run `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` for local practice. Use `node --test tests/*.test.js` and the [development guide](docs/DEVELOPMENT.md) for loopback tests. Do not put real fair records into examples.
