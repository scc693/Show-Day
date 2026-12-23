# Show Day · Feature · end-user development

Build only work tied to an actual fair-office, volunteer or recorder discussion. Keep this lane off hosted environments. Use the local instructions below and fictional examples.

[Branch policy](BRANCHES.md) · [Contributor instructions](AGENTS.md)

## Feature brief

- **Discussion** — date, role and task, with a link to an approved, sanitized issue.
- **Problem** — what failed and how the person works around it today.
- **Scope** — smallest change, exclusions and behavior when the network drops.
- **Acceptance** — example input, expected result, privacy and accessibility checks.
- **Review** — feedback, decision, test results and Canary rehearsal owner.

Run `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` for local practice. Use `node --test tests/*.test.js` and the [development guide](docs/DEVELOPMENT.md) for loopback tests. Do not put real fair records into examples.
