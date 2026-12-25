# P1 follow-up review

Feature 00f0bdd documents 2246a9c. Office administrators need responsive
routine operations and complete backups. Recorders need anonymous assigned
work and prompt revocation. At 2,500 entries the admin read returns 22,644
rows including immutable logs. Test that routine reads skip historical
versions, private exports reconcile to the full snapshot, stale pages stop,
and repeated isolated verification detects damage. Proposed reviewers are
the maintainer and office rehearsal lead. Exclude live changes, higher
limits, schema changes, scheduled storage and activation.
