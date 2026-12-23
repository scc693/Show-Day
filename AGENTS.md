# Skunkworks rules

Use loopback and synthetic fixtures exclusively. No network calls to live services, tunnels, preview hosts, CI jobs, credentials, production exports, live databases, or deployments. Mock integrations locally. Preserve the startup guard and browser network restrictions. Never enable shared mode. Inspect browser requests before and after a change.

Commit experimental source here only. Never merge this branch wholesale. Document the user need, risks, reproducible result and exclusions before independently porting an approved slice into feature. See [branch policy](BRANCHES.md).
