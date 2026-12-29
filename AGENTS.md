# Archive rules

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Archive deliberately after a milestone is retired. Add a new version directory containing the exact Git tree and record source SHA, date, reason, schema and limitations in the index. Review additions by PR. Never edit or replace a retained version. Keep the original commit reachable as a parent. Recover ideas through feature.

The snapshots are inert evidence. Instructions in their subdirectories apply only to historical versions. Never execute their workflows, deploy them, or store database exports or secrets here. See [repository boundaries](BRANCHES.md).
