-- One independent generation per single-fair database. Never copy this
-- identity or receipts into a JSON/CSV recovery target.
CREATE TABLE fair_generation (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  generation TEXT NOT NULL
) STRICT;
INSERT INTO fair_generation VALUES(1,lower(hex(randomblob(16))));

CREATE TABLE receipts (
  operationId TEXT PRIMARY KEY,
  revision INTEGER NOT NULL UNIQUE REFERENCES events(revision),
  scope TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  time TEXT NOT NULL,
  zone TEXT NOT NULL
) STRICT;
