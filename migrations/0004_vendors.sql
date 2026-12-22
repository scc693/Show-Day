CREATE TABLE vendors(id TEXT PRIMARY KEY,data TEXT NOT NULL) STRICT;
CREATE TABLE reservations(id TEXT PRIMARY KEY,data TEXT NOT NULL,
  booth TEXT GENERATED ALWAYS AS (data->>'$.booth') REFERENCES locations(id),
  vendor TEXT GENERATED ALWAYS AS (data->>'$.vendor') REFERENCES vendors(id)) STRICT;
CREATE UNIQUE INDEX occupied ON reservations(booth);
CREATE UNIQUE INDEX placed ON reservations(vendor);
