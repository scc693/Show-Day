-- Dedicated operations database. Never apply to PINE, CEDAR or lab journals.
CREATE TABLE suite_fairs (
  fair TEXT PRIMARY KEY,
  initial TEXT NOT NULL,
  review TEXT NOT NULL,
  head TEXT NOT NULL
) STRICT;
CREATE TABLE suite_records (
  fair TEXT NOT NULL REFERENCES suite_fairs(fair),
  id TEXT NOT NULL,
  position INTEGER NOT NULL,
  record TEXT NOT NULL,
  PRIMARY KEY(fair,id),
  UNIQUE(fair,position)
) STRICT;
CREATE TABLE suite_operations (
  fair TEXT NOT NULL REFERENCES suite_fairs(fair),
  revision INTEGER NOT NULL,
  operation TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  entry TEXT NOT NULL,
  receipt TEXT NOT NULL,
  PRIMARY KEY(fair,revision),
  UNIQUE(fair,operation)
) STRICT;
CREATE TRIGGER suite_next BEFORE INSERT ON suite_operations
WHEN NEW.revision != 1 + (SELECT json_extract(head,'$.revision') FROM suite_fairs WHERE fair=NEW.fair)
BEGIN
  SELECT RAISE(ABORT,'Stale revision');
END;
CREATE INDEX suite_module ON suite_records(fair,json_extract(record,'$.module'));
