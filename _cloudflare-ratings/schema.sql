CREATE TABLE IF NOT EXISTS ratings (
  id INTEGER PRIMARY KEY,
  tool TEXT NOT NULL,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  review TEXT,
  review_status TEXT NOT NULL CHECK (review_status IN ('none', 'pending', 'approved')),
  created_on TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ratings_by_tool ON ratings (tool, stars);
CREATE INDEX IF NOT EXISTS ratings_by_status ON ratings (tool, review_status, id);
-- Used only to stop repeat votes. Emptied every day by the cron trigger.
CREATE TABLE IF NOT EXISTS daily_limits (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  tool TEXT NOT NULL,
  PRIMARY KEY (day, who, tool)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_salt (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
