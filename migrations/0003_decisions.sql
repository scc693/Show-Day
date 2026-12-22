CREATE TABLE decisions(id TEXT PRIMARY KEY,data TEXT NOT NULL,
  exhibit TEXT GENERATED ALWAYS AS (data->>'$.exhibit') REFERENCES entries(id),
  session TEXT GENERATED ALWAYS AS (data->>'$.session') REFERENCES sessions(id)) STRICT;
CREATE UNIQUE INDEX decision_version ON decisions(exhibit,json_extract(data,'$.version'));
