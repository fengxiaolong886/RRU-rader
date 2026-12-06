CREATE TABLE radar_events (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT NOT NULL,
  company TEXT NOT NULL,
  published_date TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  collected_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX radar_events_recent ON radar_events (published_date DESC, collected_at DESC);
--> statement-breakpoint
CREATE TABLE radar_sources (
  id TEXT PRIMARY KEY NOT NULL,
  last_checked TEXT NOT NULL,
  last_success TEXT,
  item_count INTEGER NOT NULL,
  error TEXT
);
--> statement-breakpoint
CREATE TABLE radar_refresh_lock (
  id INTEGER PRIMARY KEY NOT NULL,
  holder TEXT NOT NULL,
  lease_until TEXT NOT NULL
);
