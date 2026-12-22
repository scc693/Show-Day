ALTER TABLE entries ADD COLUMN id TEXT;
UPDATE entries SET id='legacy-'||tag;
CREATE UNIQUE INDEX stable_entry ON entries(id);
CREATE TRIGGER require_id BEFORE INSERT ON entries WHEN NEW.id IS NULL
BEGIN SELECT RAISE(ABORT,'Upgrade Show Day'); END;
CREATE TRIGGER immutable_id BEFORE UPDATE OF id ON entries WHEN NEW.id IS NOT OLD.id
BEGIN SELECT RAISE(ABORT,'Immutable exhibit'); END;
ALTER TABLE entries ADD COLUMN station TEXT REFERENCES locations(id);
ALTER TABLE entries ADD COLUMN status TEXT NOT NULL DEFAULT 'Present';
ALTER TABLE entries ADD COLUMN reason TEXT NOT NULL DEFAULT '';
ALTER TABLE entries ADD COLUMN origin TEXT NOT NULL DEFAULT '';
UPDATE entries SET origin='Legacy' WHERE award<>'';
CREATE TABLE locations(id TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT;
CREATE TABLE staff(id TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT;
CREATE UNIQUE INDEX linked_account ON staff(json_extract(data,'$.account')) WHERE json_extract(data,'$.account')<>'';
CREATE TABLE judges(id TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT;
CREATE TABLE sessions(id TEXT PRIMARY KEY, data TEXT NOT NULL,
  judge TEXT GENERATED ALWAYS AS (data->>'$.judge') REFERENCES judges(id),
  station TEXT GENERATED ALWAYS AS (data->>'$.station') REFERENCES locations(id)) STRICT;
CREATE TABLE seats(id TEXT PRIMARY KEY, data TEXT NOT NULL,
  session TEXT GENERATED ALWAYS AS (data->>'$.session') REFERENCES sessions(id),
  staff TEXT GENERATED ALWAYS AS (data->>'$.staff') REFERENCES staff(id)) STRICT;
CREATE UNIQUE INDEX numbered ON seats(session,json_extract(data,'$.number'));
CREATE UNIQUE INDEX one_seat ON seats(session,staff);
CREATE TABLE settings(id TEXT PRIMARY KEY,data TEXT NOT NULL) STRICT;
CREATE TABLE history(id TEXT PRIMARY KEY,data TEXT NOT NULL) STRICT;
