-- One fair per database. The event's unique revision guards each atomic batch.
CREATE TABLE IF NOT EXISTS exhibitors (
  person TEXT PRIMARY KEY NOT NULL CHECK(length(person) BETWEEN 1 AND 10 AND person NOT GLOB '*[^0-9]*'),
  fullname TEXT NOT NULL CHECK(length(fullname) BETWEEN 1 AND 64),
  address TEXT NOT NULL CHECK(length(address) BETWEEN 1 AND 100)
) STRICT;
CREATE TABLE IF NOT EXISTS entries (
  tag TEXT PRIMARY KEY NOT NULL CHECK(length(tag)=5 AND tag NOT GLOB '*[^0-9]*'),
  person TEXT NOT NULL REFERENCES exhibitors(person),
  division TEXT NOT NULL CHECK(division IN ('Adult','Youth','Open','Junior')),
  dept TEXT NOT NULL,
  class_name TEXT NOT NULL,
  lot TEXT NOT NULL,
  entry TEXT NOT NULL,
  description TEXT NOT NULL,
  award TEXT NOT NULL DEFAULT '' CHECK(award IN ('','First','Second','Third','No award','Blue','Red','White')),
  position INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS by_exhibitor ON entries(person);
CREATE UNIQUE INDEX IF NOT EXISTS adult_placing ON entries(dept,class_name,award)
  WHERE division='Adult' AND award IN ('First','Second','Third');
CREATE TABLE IF NOT EXISTS events (
  revision INTEGER PRIMARY KEY CHECK(revision>0),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
