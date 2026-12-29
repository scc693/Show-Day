# Backup rules

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.

Only the main rotation job or a reviewed repair may update this branch. Keep both trees byte-exact. On failure pause main merges and rerun rotation for the latest main head. Match both source IDs and tree IDs before recovery. Create a topic from main, restore the selected source tree on it and review the diff, schema and tests before any release. Never reset main.

The snapshots are inert evidence. Instructions in their subdirectories apply only to historical versions. Never execute their workflows, deploy them, or store database exports or secrets here. See [repository boundaries](BRANCHES.md).
