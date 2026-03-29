-- D1 schema for prediction history
-- Run: wrangler d1 execute cybersec-history --file=./schema.sql

CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  input_type TEXT NOT NULL CHECK(input_type IN ('csv', 'url', 'text')),
  model_used TEXT NOT NULL,
  result_summary TEXT NOT NULL,  -- JSON string
  metadata TEXT,                 -- JSON string, nullable
  confidence_avg REAL,
  uncertain_count INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_predictions_timestamp ON predictions(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_predictions_input_type ON predictions(input_type);
