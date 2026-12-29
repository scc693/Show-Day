# Show Day · 2.0-Skunkworks rules

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.
>
> Develop and test in **Codex Cloud** by default. Use **Codex Desktop** only when a task explicitly requires it. Record why Desktop is needed.

For routine development use loopback and synthetic fixtures. Only separately authorized private testing follows [the preview rules](preview/README.md). For routine work apply these restrictions. No network calls to live services, tunnels, preview hosts, CI jobs, credentials, production exports, live databases, or deployments. Mock integrations locally. Preserve the startup guard and browser network restrictions. Never enable shared mode. Inspect browser requests before and after a change.

Commit experimental source here only. Never merge this branch wholesale. Document the user need, risks, reproducible result and exclusions before requesting manual release authorization. See [branch policy](BRANCHES.md).
