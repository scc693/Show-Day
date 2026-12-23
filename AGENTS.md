# Backup rules

Only the main rotation job or a reviewed repair may update this branch. Keep both trees byte-exact. On failure pause main merges and rerun rotation for the latest main head. Match both source IDs and tree IDs before recovery. Create a topic from main, restore the selected source tree on it and review the diff, schema and tests before any release. Never reset main.

The snapshots are inert evidence. Instructions in their subdirectories apply only to historical versions. Never execute their workflows, deploy them, or store database exports or secrets here. See [repository boundaries](BRANCHES.md).
